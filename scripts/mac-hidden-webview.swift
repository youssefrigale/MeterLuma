// swift scripts/mac-hidden-webview.swift [dist-directory] [--default-policy] [--without-wakes]
import AppKit
import WebKit

let arguments = CommandLine.arguments.dropFirst()
let flags = arguments.filter { $0.hasPrefix("--") }
let directories = arguments.filter { !$0.hasPrefix("--") }
guard flags.allSatisfy({ ["--default-policy", "--without-wakes"].contains($0) }), directories.count <= 1 else {
    fputs("Usage: swift scripts/mac-hidden-webview.swift [dist-directory] [--default-policy] [--without-wakes]\n", stderr)
    exit(2)
}
let defaultPolicy = flags.contains("--default-policy")
let wakesEnabled = !flags.contains("--without-wakes")
let dist = URL(fileURLWithPath: directories.first ?? "dist").standardizedFileURL
guard FileManager.default.fileExists(atPath: dist.appendingPathComponent("index.html").path) else {
    fputs("Missing production index.html. Run npm run build or supply its dist directory.\n", stderr)
    exit(2)
}

let start = Date()
func report(_ name: String, _ event: String) {
    print(String(format: "%.2fs", Date().timeIntervalSince(start)), name, event)
    fflush(stdout)
}
func fail(_ explanation: String) -> Never {
    fputs("FAIL \(explanation)\n", stderr)
    exit(1)
}

final class Probe: NSObject, WKURLSchemeHandler, WKScriptMessageHandler {
    let cached: Bool
    let stallResetTimer: Bool
    var name: String { stallResetTimer ? "cached reset (JS timer held)" : cached ? "cached reset" : "delayed live" }
    var window: NSWindow!
    var pending = false
    var received = false
    var passed = false
    var resetAt: Int64?
    var quotaRequests = 0
    var deadline: Int64?
    var timer: DispatchWorkItem?
    var outstandingWakes: [String] = []
    var completionObserved = false
    var resetDeadlineArmed = false
    var heldTimerObserved = false
    var resetWakeObserved = false
    var resumeObserved = false
    var resumeObserver: NSObjectProtocol?
    var webView: WKWebView!
    var usageVerified: Bool {
        passed && (!wakesEnabled || completionObserved && (!cached || resetDeadlineArmed)
                   && (!stallResetTimer || heldTimerObserved && resetWakeObserved))
    }
    var delayedTasks: [ObjectIdentifier: DispatchWorkItem] = [:]

    init(cached: Bool, stallResetTimer: Bool = false) {
        self.cached = cached
        self.stallResetTimer = stallResetTimer
    }

    func load() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        // Matches the Tauri window builder. On macOS 13 WebKit uses its default policy.
        if #available(macOS 14.0, *), !defaultPolicy { config.preferences.inactiveSchedulingPolicy = .none }
        config.setURLSchemeHandler(self, forURLScheme: "tauri")
        config.setURLSchemeHandler(self, forURLScheme: "ipc")
        config.userContentController.add(self, name: "probe")
        config.userContentController.addUserScript(WKUserScript(source: """
            const post = (event, data = {}) => window.webkit.messageHandlers.probe.postMessage(
              { event, hidden: document.hidden, ...data });
            window.addEventListener('meterluma-usage-wake', () => post('wake receipt'));
            let heldResetAt = null;
            if (\(stallResetTimer)) {
              const schedule = window.setTimeout.bind(window);
              window.setTimeout = (callback, delay = 0, ...args) => {
                // Only defer timers due at this fixture's reset. Keep real handles and cancellation.
                if (heldResetAt !== null && Math.abs(Date.now() + Number(delay) - heldResetAt) < 250) {
                  post('held reset timer', { resetAt: heldResetAt });
                  return schedule(callback, 60_000, ...args);
                }
                return schedule(callback, delay, ...args);
              };
            }
            window.isTauri = true;
            window.__TAURI_INTERNALS__ = { invoke: async (cmd, args = {}) => {
              if (cmd === 'set_usage_wake') { post('arm', { deadline: args.deadline }); return; }
              if (cmd === 'set_tray_summary') post('tray', { status: args.status });
              if (cmd === 'read_usage_history') return null;
              if (cmd !== 'refresh_provider') return false;
              const response = await fetch('ipc://localhost/refresh_provider', { method: 'POST' });
              const body = await response.json();
              post('quota reply');
              if (!response.ok) {
                heldResetAt = body.lastSnapshot.metrics[0].resetAt;
                throw body;
              }
              return body;
            }};
            localStorage.setItem('meterluma.settings.v2', JSON.stringify({
              liveProviders: ['codex'], enabled: ['codex'], legalVersion: '1.1-providers-7',
              demo: false, language: 'en'
            }));
            window.addEventListener('error', (event) => post('error', { message: event.message }));
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let frame = NSRect(x: 0, y: 0, width: 360, height: 440)
        window = NSWindow(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
        webView = WKWebView(frame: frame, configuration: config)
        window.contentView = webView
        webView.load(URLRequest(url: URL(string: "tauri://localhost/")!))
    }

    func wake(_ reason: String) {
        guard wakesEnabled else { return }
        outstandingWakes.append(reason)
        report(name, "dispatching " + reason + " wake")
        webView.evaluateJavaScript("window.dispatchEvent(new Event('meterluma-usage-wake'))") { _, error in
            if let error { fail("Native wake evaluation failed: " + error.localizedDescription) }
        }
    }

    func arm(_ next: Int64?) {
        guard deadline != next else { return }
        timer?.cancel()
        timer = nil
        deadline = next
        guard let next else { return }
        if cached && next == resetAt { resetDeadlineArmed = true }
        let delay = max(0, next - milliseconds())
        report(name, "renderer requested deadline \(next), in \(delay) ms")
        guard wakesEnabled else { return }
        let item = DispatchWorkItem { [weak self] in
            guard let self, self.deadline == next else { return }
            self.deadline = nil
            self.timer = nil
            if self.milliseconds() < next { self.arm(next); return }
            self.wake(self.cached && next == self.resetAt ? "cached-reset deadline" : "deadline")
        }
        timer = item
        DispatchQueue.main.asyncAfter(wallDeadline: .now() + .milliseconds(Int(delay)), execute: item)
    }

    func observeSimulatedResume() {
        resumeObserver = NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didWakeNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.wake("process-local resume") }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { fail("\(name): invalid bridge message") }
        guard !window.isVisible && body["hidden"] as? Bool == true else { fail("\(name): panel became visible") }
        if body["event"] as? String == "arm" {
            if let time = body["deadline"] as? NSNumber { arm(time.int64Value) }
            else if body["deadline"] is NSNull { arm(nil) }
            else { fail(name + ": invalid deadline") }
            return
        }
        if body["event"] as? String == "held reset timer" {
            guard stallResetTimer, let time = body["resetAt"] as? NSNumber, time.int64Value == resetAt
            else { fail(name + ": unexpected renderer timer") }
            heldTimerObserved = true
            report(name, "deferred the renderer’s own reset timer beyond the test window")
            return
        }
        if body["event"] as? String == "wake receipt" {
            guard !outstandingWakes.isEmpty else { fail(name + ": unexpected wake event") }
            let reason = outstandingWakes.removeFirst()
            report(name, "renderer received " + reason + " wake while hidden")
            if reason == "completion" { completionObserved = true }
            if reason == "cached-reset deadline" { resetWakeObserved = true }
            if reason == "process-local resume" { resumeObserved = true }
            return
        }
        if body["event"] as? String == "quota reply" { report(name, "WKWebView processed quota response"); return }
        guard body["event"] as? String == "tray" else { fail("\(name): \(body["message"] ?? "unexpected script event")") }
        if let status = body["status"] as? [String: Any], status["provider"] as? String == "codex" {
            if status["value"] as? String == "…" && !pending {
                pending = true
                report(name, "pending provider")
            } else if let remaining = status["remaining"] as? Int, !received {
                guard pending, resetAt != nil, remaining == (cached ? 78 : 58), status["cached"] as? Bool == cached
                else { fail("\(name): incorrect percentage, label or transition order") }
                received = true
                passed = !cached
                report(name, "received \(remaining)% while hidden")
            }
        } else if cached && received && !passed && body["status"] is NSNull {
            guard let resetAt, milliseconds() >= resetAt else { fail("cached reading cleared before its reset") }
            if stallResetTimer && !(heldTimerObserved && resetWakeObserved) {
                fail(name + ": cached reading disappeared before the held timer was replaced by a native wake")
            }
            passed = true
            report(name, "removed expired percentage while hidden")
        }
    }

    private func milliseconds() -> Int64 { Int64(Date().timeIntervalSince1970 * 1000) }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "localhost" else { fail("\(name): invalid fixture URL") }
        if url.scheme == "tauri" {
            let path = url.path == "/" || url.path.isEmpty ? "index.html" : String(url.path.dropFirst())
            let file = dist.appendingPathComponent(path).resolvingSymlinksInPath().standardizedFileURL
            guard file.path.hasPrefix(dist.resolvingSymlinksInPath().path + "/"), let data = try? Data(contentsOf: file) else {
                fail("\(name): missing production asset \(path)")
            }
            let mime = ["html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml",
                        "woff2": "font/woff2", "png": "image/png"][file.pathExtension] ?? "application/octet-stream"
            respond(task, 200, mime, data)
            return
        }
        guard url.scheme == "ipc", url.path == "/refresh_provider" else { fail("\(name): unexpected IPC request") }
        if task.request.httpMethod == "OPTIONS" { respond(task, 200, "text/plain", Data()); return }
        guard task.request.httpMethod == "POST" else { fail("\(name): unexpected request method") }
        quotaRequests += 1
        guard quotaRequests == 1 else { fail("\(name): unexpected second provider request") }
        report(name, "native IPC received quota request")
        let key = ObjectIdentifier(task)
        let reply = DispatchWorkItem {
            self.delayedTasks.removeValue(forKey: key)
            let now = self.milliseconds()
            let reset = now + (self.cached ? 3_000 : 300_000)
            self.resetAt = reset
            let snapshot: [String: Any] = [
                "id": "codex", "name": "Codex", "plan": "Pro", "fetchedAt": now - (self.cached ? 60_000 : 0),
                "metrics": [["label": "Session", "usedPercent": self.cached ? 22 : 42, "resetAt": reset]]
            ]
            let body: [String: Any] = self.cached
                ? ["code": "rate_limited", "message": "Fixture cooldown.", "retryAt": now + 3_600_000, "lastSnapshot": snapshot]
                : snapshot
            let data = try! JSONSerialization.data(withJSONObject: body)
            report(self.name, "native IPC delivering quota")
            self.respond(task, self.cached ? 429 : 200, "application/json", data)
            if wakesEnabled { DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.wake("completion") } }
        }
        delayedTasks[key] = reply
        // Allow WebKit to apply the inactive-window scheduling policy before native IPC resumes.
        DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: reply)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        delayedTasks.removeValue(forKey: ObjectIdentifier(task))?.cancel()
    }

    private func respond(_ task: WKURLSchemeTask, _ status: Int, _ mime: String, _ data: Data) {
        let headers = ["Content-Type": mime, "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS"]
        task.didReceive(HTTPURLResponse(url: task.request.url!, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }
}

NSApplication.shared.setActivationPolicy(.accessory)
let policy: String
if #available(macOS 14.0, *), !defaultPolicy { policy = "inactiveSchedulingPolicy.none" }
else { policy = "system default (no scheduling override)" }
report("configuration", "\(ProcessInfo.processInfo.operatingSystemVersionString), \(dist.path), \(policy), wakes=\(wakesEnabled)")
// In the ordinary probe either clock may win. The third probe independently proves the
// native deadline path when WebKit suspends JavaScript timers. Keep the control unmodified.
var probes = [Probe(cached: false), Probe(cached: true)]
if wakesEnabled { probes.append(Probe(cached: true, stallResetTimer: true)) }
for probe in probes { probe.load() }
while Date().timeIntervalSince(start) < 45 && !probes.allSatisfy(\.usageVerified) {
    RunLoop.main.run(until: Date().addingTimeInterval(0.1))
}
for probe in probes {
    guard probe.usageVerified, !probe.window.isVisible else {
        fail("\(probe.name): timed out or window became visible (pending=\(probe.pending), received=\(probe.received), passed=\(probe.passed), completionWake=\(probe.completionObserved), resetArmed=\(probe.resetDeadlineArmed), heldTimer=\(probe.heldTimerObserved), resetWake=\(probe.resetWakeObserved))")
    }
}
if wakesEnabled {
    for probe in probes { probe.observeSimulatedResume() }
    report("resume", "posting process-local NSWorkspace.didWakeNotification")
    NSWorkspace.shared.notificationCenter.post(name: NSWorkspace.didWakeNotification, object: nil)
    let stop = Date().addingTimeInterval(5)
    while Date() < stop && !probes.allSatisfy(\.resumeObserved) { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
    for probe in probes {
        if let observer = probe.resumeObserver { NSWorkspace.shared.notificationCenter.removeObserver(observer) }
        guard probe.resumeObserved, !probe.window.isVisible else { fail(probe.name + ": resume wake was not received while hidden") }
    }
}
report("PASS", "live update and cached reset completed without opening a panel")
