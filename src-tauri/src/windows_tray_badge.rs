use crate::{
    tray_status::WINDOWS_READING_TRAY_ID,
    windows_reading_icon::{self, BadgeFrame, Highlight},
};
use std::cell::{Cell, OnceCell, RefCell};
use tauri::{
    menu::{ContextMenu, Menu},
    AppHandle, Position, Size, Wry,
};
use windows::{
    core::{w, Error, Result, BOOL, PCWSTR},
    Win32::{
        Foundation::{
            GetLastError, ERROR_CLASS_ALREADY_EXISTS, HWND, LPARAM, LRESULT, RECT, WPARAM,
        },
        Graphics::Gdi::*,
        System::{
            LibraryLoader::GetModuleHandleW,
            Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD},
        },
        UI::{
            Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK},
            Controls::WM_MOUSELEAVE,
            HiDpi::GetDpiForWindow,
            Input::KeyboardAndMouse::{TrackMouseEvent, TME_LEAVE, TRACKMOUSEEVENT},
            Shell::{
                SHAppBarMessage, SHQueryUserNotificationState, ABM_GETSTATE, ABS_AUTOHIDE,
                APPBARDATA, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
            },
            WindowsAndMessaging::*,
        },
    },
};

const POLL_MS: u32 = 500;
const BADGE_TIMER: usize = 1;
const BADGE_CLASS: PCWSTR = w!("MeterLumaUsageBadge");

thread_local! {
    static BADGE: Cell<HWND> = const { Cell::new(HWND(std::ptr::null_mut())) };
    static APP: OnceCell<AppHandle> = const { OnceCell::new() };
    static MENU: OnceCell<Menu<Wry>> = const { OnceCell::new() };
    static SHELL_HOOKS: OnceCell<[ShellHook; 2]> = const { OnceCell::new() };
    static LABEL: RefCell<Option<String>> = const { RefCell::new(None) };
    static PAINTED: RefCell<Option<BadgeFrame>> = const { RefCell::new(None) };
    static HIGHLIGHT: Cell<Highlight> = const { Cell::new(Highlight::Idle) };
    static IGNORE_LEFT_RELEASE: Cell<bool> = const { Cell::new(false) };
}

pub fn start(app: &AppHandle, menu: &Menu<Wry>) {
    let window = match unsafe { create_badge() } {
        Ok(window) => window,
        Err(error) => {
            eprintln!("Could not create the Windows tray badge: {error}");
            return;
        }
    };
    BADGE.set(window);
    APP.with(|handle| {
        let _ = handle.set(app.clone());
    });
    MENU.with(|slot| {
        let _ = slot.set(menu.clone());
    });
    SHELL_HOOKS.with(|hooks| {
        let _ = hooks.set([
            ShellHook::new(EVENT_SYSTEM_FOREGROUND, 0),
            ShellHook::new(EVENT_OBJECT_REORDER, taskbar_process()),
        ]);
    });
}

pub fn update(app: &AppHandle, label: Option<String>) {
    let _ = app.run_on_main_thread(move || {
        let window = BADGE.get();
        if window.is_invalid() {
            return;
        }
        let has_reading = label.is_some();
        LABEL.replace(label);
        if has_reading {
            unsafe {
                SetTimer(Some(window), BADGE_TIMER, POLL_MS, None);
            }
            refresh_badge(window);
        } else {
            unsafe {
                let _ = KillTimer(Some(window), BADGE_TIMER);
            }
            hide_badge(window);
            PAINTED.replace(None);
        }
    });
}

fn taskbar_window() -> Option<HWND> {
    unsafe { FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()).ok() }
}

fn taskbar_process() -> u32 {
    let mut process = 0;
    if let Some(window) = taskbar_window() {
        unsafe {
            GetWindowThreadProcessId(window, Some(&mut process));
        }
    }
    process
}

struct ShellHook(HWINEVENTHOOK);

impl ShellHook {
    fn new(event: u32, process: u32) -> Self {
        Self(unsafe {
            SetWinEventHook(
                event,
                event,
                None,
                Some(shell_event),
                process,
                0,
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
            )
        })
    }
}

impl Drop for ShellHook {
    fn drop(&mut self) {
        if !self.0.is_invalid() {
            unsafe {
                let _ = UnhookWinEvent(self.0);
            }
        }
    }
}

unsafe extern "system" fn shell_event(
    _: HWINEVENTHOOK,
    event: u32,
    window: HWND,
    object: i32,
    _: i32,
    _: u32,
    _: u32,
) {
    if event == EVENT_SYSTEM_FOREGROUND {
        restack();
    } else if object == OBJID_WINDOW.0 && taskbar_window() == Some(window) {
        let badge = BADGE.get();
        if !badge.is_invalid() {
            refresh_badge(badge);
        }
    }
}

pub fn restack() {
    let badge = BADGE.get();
    if badge.is_invalid() || !unsafe { IsWindowVisible(badge).as_bool() } {
        return;
    }
    let Some(taskbar) = taskbar_window() else {
        hide_badge(badge);
        return;
    };
    if !taskbar_shown(taskbar)
        || monitor_for(taskbar)
            .is_some_and(|monitor| foreground_covers_monitor(taskbar, &monitor.rcMonitor))
        || !window_rect(taskbar)
            .zip(window_rect(badge))
            .is_some_and(|(bar, badge)| contains(&bar, &badge))
    {
        hide_badge(badge);
        return;
    }
    let mut order = TrayOrder {
        badge,
        taskbar,
        covered: false,
    };
    unsafe {
        let _ = EnumWindows(
            Some(check_tray_order),
            LPARAM(&mut order as *mut TrayOrder as isize),
        );
        if order.covered {
            // Explorer raises the taskbar on clicks, even if neither window moved.
            let _ = raise_badge(badge);
        }
    }
}

struct TrayOrder {
    badge: HWND,
    taskbar: HWND,
    covered: bool,
}

unsafe extern "system" fn check_tray_order(window: HWND, order: LPARAM) -> BOOL {
    // EnumWindows calls back synchronously with the live stack state passed by restack.
    let order = &mut *(order.0 as *mut TrayOrder);
    if window == order.taskbar {
        order.covered = true;
    }
    BOOL::from(!order.covered && window != order.badge)
}

fn badge_frame(app: &AppHandle, label: String) -> Option<BadgeFrame> {
    let taskbar = taskbar_window()?;
    if !taskbar_shown(taskbar)
        || foreground_covers_monitor(taskbar, &monitor_for(taskbar)?.rcMonitor)
    {
        return None;
    }
    let bar = window_rect(taskbar)?;
    let provider = tray_icon_rect(app, "meterluma")?;
    let reading = tray_icon_rect(app, WINDOWS_READING_TRAY_ID)?;
    let rect = merged_rect(&bar, &provider, &reading)?;
    let dpi = unsafe { GetDpiForWindow(taskbar) as i32 }.max(96);
    // Explorer centers the 16 logical pixel mark in its slot, followed here by a 4px gap.
    let text_left = (provider.right - provider.left) / 2 + 12 * dpi / 96;
    Some(BadgeFrame {
        rect,
        label,
        dpi,
        text_left,
        highlight: HIGHLIGHT.get(),
    })
}

fn merged_rect(bar: &RECT, provider: &RECT, reading: &RECT) -> Option<RECT> {
    // Shell_NotifyIconGetRect gives each reserved cell, not merely its ink.
    // Require touching cells in left-to-right order so we never intercept a neighbor.
    if bar.right - bar.left <= bar.bottom - bar.top
        || provider.right != reading.left
        || provider.top != reading.top
        || provider.bottom != reading.bottom
        || !contains(bar, provider)
        || !contains(bar, reading)
        || provider.right - provider.left != reading.right - reading.left
    {
        return None;
    }
    Some(RECT {
        right: reading.right,
        ..*provider
    })
}

fn tray_icon_rect(app: &AppHandle, id: &str) -> Option<RECT> {
    let rect = app.tray_by_id(id)?.rect().ok()??;
    let (Position::Physical(position), Size::Physical(size)) = (rect.position, rect.size) else {
        return None;
    };
    if size.width == 0 || size.height == 0 {
        return None;
    }
    Some(RECT {
        left: position.x,
        top: position.y,
        right: position.x + size.width as i32,
        bottom: position.y + size.height as i32,
    })
}

fn window_rect(window: HWND) -> Option<RECT> {
    let mut rect = RECT::default();
    unsafe {
        GetWindowRect(window, &mut rect).ok()?;
    }
    Some(rect)
}

fn monitor_for(window: HWND) -> Option<MONITORINFO> {
    unsafe {
        let monitor = MonitorFromWindow(window, MONITOR_DEFAULTTONULL);
        let mut bounds = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        GetMonitorInfoW(monitor, &mut bounds)
            .as_bool()
            .then_some(bounds)
    }
}

fn taskbar_shown(taskbar: HWND) -> bool {
    unsafe {
        let mut state = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            ..Default::default()
        };
        if !IsWindowVisible(taskbar).as_bool()
            || SHAppBarMessage(ABM_GETSTATE, &mut state) & ABS_AUTOHIDE as usize != 0
        {
            return false;
        }
        let shell_state = SHQueryUserNotificationState().ok();
        !matches!(
            shell_state,
            Some(QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE)
        )
    }
}

fn foreground_covers_monitor(taskbar: HWND, monitor: &RECT) -> bool {
    unsafe {
        let foreground = GetForegroundWindow();
        if foreground.is_invalid() || foreground == taskbar {
            return false;
        }
        let mut name = [0; 16];
        let length = GetClassNameW(foreground, &mut name) as usize;
        if matches!(
            String::from_utf16_lossy(&name[..length]).as_str(),
            r"Progman" | r"WorkerW"
        ) {
            return false;
        }
        window_rect(foreground).is_some_and(|rect| contains(&rect, monitor))
    }
}

fn contains(outer: &RECT, inner: &RECT) -> bool {
    outer.left <= inner.left
        && outer.top <= inner.top
        && outer.right >= inner.right
        && outer.bottom >= inner.bottom
}

fn refresh_badge(window: HWND) {
    let Some(frame) = current_frame() else {
        hide_badge(window);
        return;
    };
    if PAINTED.with_borrow(|painted| painted.as_ref() != Some(&frame)) {
        if let Err(error) = unsafe { paint_frame(window, &frame) } {
            hide_badge(window);
            eprintln!("Could not paint the Windows tray badge: {error}");
            return;
        }
        PAINTED.replace(Some(frame));
    }
    if unsafe { IsWindowVisible(window).as_bool() } {
        restack();
    } else {
        let _ = unsafe { raise_badge(window) };
    }
}

fn current_frame() -> Option<BadgeFrame> {
    let label = LABEL.with_borrow(Clone::clone)?;
    let app = APP.with(|app| app.get().cloned())?;
    badge_frame(&app, label)
}

fn hide_badge(window: HWND) {
    HIGHLIGHT.set(Highlight::Idle);
    if unsafe { IsWindowVisible(window).as_bool() } {
        unsafe {
            let _ = ShowWindow(window, SW_HIDE);
        }
    }
}

unsafe fn create_badge() -> Result<HWND> {
    let instance = GetModuleHandleW(PCWSTR::null())?.into();
    let class = WNDCLASSW {
        style: CS_DBLCLKS,
        hInstance: instance,
        hCursor: LoadCursorW(None, IDC_ARROW)?,
        lpfnWndProc: Some(badge_proc),
        lpszClassName: BADGE_CLASS,
        ..Default::default()
    };
    if RegisterClassW(&class) == 0 && GetLastError() != ERROR_CLASS_ALREADY_EXISTS {
        return Err(Error::from_thread());
    }
    CreateWindowExW(
        WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
        BADGE_CLASS,
        PCWSTR::null(),
        WS_POPUP,
        0,
        0,
        0,
        0,
        None,
        None,
        Some(instance),
        None,
    )
}

unsafe fn paint_frame(window: HWND, frame: &BadgeFrame) -> Result<()> {
    windows_reading_icon::paint_overlay(window, frame)?;
    let text: Vec<_> = frame
        .label
        .encode_utf16()
        .chain(std::iter::once(0))
        .collect();
    SetWindowTextW(window, PCWSTR(text.as_ptr()))
}

unsafe fn raise_badge(window: HWND) -> Result<()> {
    SetWindowPos(
        window,
        Some(HWND_TOPMOST),
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
    )
}

#[derive(Debug, PartialEq)]
enum BadgeClick {
    Toggle,
    Open,
    Menu,
}

fn click_badge(window: HWND, click: BadgeClick) {
    let Some(frame) = current_frame() else {
        hide_badge(window);
        return;
    };
    if PAINTED.with_borrow(|painted| painted.as_ref() != Some(&frame)) {
        return;
    }
    let Some(app) = APP.with(|app| app.get().cloned()) else {
        return;
    };
    let rect = frame.rect;
    let point = (
        f64::from(rect.left + rect.right) / 2.0,
        f64::from(rect.top + rect.bottom) / 2.0,
    );
    match click {
        BadgeClick::Toggle => crate::quick::tray_click(&app, point),
        BadgeClick::Open => crate::quick::open(&app, Some(point)),
        BadgeClick::Menu => show_tray_menu(&app, rect),
    }
    restack();
}

fn show_tray_menu(app: &AppHandle, frame: RECT) {
    let Some(menu) = MENU.with(|slot| slot.get().cloned()) else {
        return;
    };
    let Some(tray) = app.tray_by_id("meterluma") else {
        return;
    };
    let Ok(owner) = tray.with_inner_tray_icon(|inner| inner.window_handle() as isize) else {
        return;
    };
    let Ok(popup) = menu.hpopupmenu() else {
        return;
    };
    // The tray HWND already handles menu commands. Release the tray's borrow
    // before tracking the menu, since that call pumps messages until dismissal.
    let owner = HWND(owner as *mut _);
    unsafe {
        let _ = SetForegroundWindow(owner);
        let _ = TrackPopupMenu(
            HMENU(popup as *mut _),
            TPM_BOTTOMALIGN | TPM_LEFTALIGN,
            frame.left,
            frame.top,
            None,
            owner,
            None,
        );
        let _ = PostMessageW(Some(owner), WM_NULL, WPARAM(0), LPARAM(0));
    }
}

fn mouse_click(message: u32, ignore_left_release: &Cell<bool>) -> Option<BadgeClick> {
    match message {
        WM_LBUTTONDOWN => {
            ignore_left_release.set(false);
            None
        }
        WM_LBUTTONDBLCLK => {
            // Windows still sends another button-up after the double click.
            ignore_left_release.set(true);
            Some(BadgeClick::Open)
        }
        WM_LBUTTONUP if !ignore_left_release.replace(false) => Some(BadgeClick::Toggle),
        WM_RBUTTONUP => Some(BadgeClick::Menu),
        _ => None,
    }
}

fn taskbar_highlight() -> Highlight {
    // Windows lets the taskbar and apps use different themes.
    let mut light = 0u32;
    let mut bytes = size_of::<u32>() as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"),
            w!("SystemUsesLightTheme"),
            RRF_RT_REG_DWORD,
            None,
            Some((&raw mut light).cast()),
            Some(&mut bytes),
        )
    };
    if status.is_ok() && light != 0 {
        Highlight::OnLight
    } else {
        Highlight::OnDark
    }
}

fn enter_badge(window: HWND) {
    if HIGHLIGHT.get() != Highlight::Idle {
        return;
    }
    let mut tracking = TRACKMOUSEEVENT {
        cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
        dwFlags: TME_LEAVE,
        hwndTrack: window,
        ..Default::default()
    };
    // Never leave a highlight stuck if the shell is already hiding the badge.
    if unsafe { TrackMouseEvent(&mut tracking) }.is_ok() {
        HIGHLIGHT.set(taskbar_highlight());
        refresh_badge(window);
    }
}

unsafe extern "system" fn badge_proc(
    window: HWND,
    message: u32,
    word: WPARAM,
    long: LPARAM,
) -> LRESULT {
    match message {
        WM_MOUSEACTIVATE => LRESULT(MA_NOACTIVATE as isize),
        WM_MOUSEMOVE => {
            enter_badge(window);
            LRESULT(0)
        }
        WM_MOUSELEAVE => {
            if HIGHLIGHT.replace(Highlight::Idle) != Highlight::Idle {
                refresh_badge(window);
            }
            LRESULT(0)
        }
        WM_TIMER if word.0 == BADGE_TIMER => {
            refresh_badge(window);
            LRESULT(0)
        }
        WM_LBUTTONDOWN | WM_LBUTTONUP | WM_LBUTTONDBLCLK | WM_RBUTTONUP => {
            if let Some(click) = IGNORE_LEFT_RELEASE.with(|ignore| mouse_click(message, ignore)) {
                click_badge(window, click);
            }
            LRESULT(0)
        }
        _ => DefWindowProcW(window, message, word, long),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn double_click_opens_without_toggling_on_its_trailing_release() {
        let ignore = Cell::new(false);
        assert_eq!(mouse_click(WM_LBUTTONDOWN, &ignore), None);
        assert_eq!(mouse_click(WM_LBUTTONUP, &ignore), Some(BadgeClick::Toggle));
        assert_eq!(
            mouse_click(WM_LBUTTONDBLCLK, &ignore),
            Some(BadgeClick::Open)
        );
        assert_eq!(mouse_click(WM_LBUTTONUP, &ignore), None);
        assert_eq!(mouse_click(WM_LBUTTONDOWN, &ignore), None);
        assert_eq!(mouse_click(WM_LBUTTONUP, &ignore), Some(BadgeClick::Toggle));
    }

    #[test]
    fn merged_tray_uses_only_the_two_owned_adjacent_cells() {
        let rect = |left, top, right, bottom| RECT {
            left,
            top,
            right,
            bottom,
        };
        let bar = rect(0, 1032, 2560, 1080);
        let provider = rect(1877, 1032, 1909, 1080);
        let reading = rect(1909, 1032, 1941, 1080);
        assert_eq!(
            merged_rect(&bar, &provider, &reading),
            Some(rect(1877, 1032, 1941, 1080))
        );
        assert_eq!(merged_rect(&bar, &reading, &provider), None);
        assert_eq!(
            merged_rect(&bar, &provider, &rect(1941, 1032, 1973, 1080)),
            None
        );
        assert_eq!(
            merged_rect(&bar, &provider, &rect(1909, 984, 1941, 1032)),
            None
        );
        assert_eq!(
            merged_rect(&rect(1877, 0, 1941, 1080), &provider, &reading),
            None
        );
    }
}
