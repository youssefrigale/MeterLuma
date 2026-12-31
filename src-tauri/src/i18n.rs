//! Text the native app shows itself: the tray menu, update and file dialogs, and the notification title.
//! The panel reports its language through `set_language`; English is used until then. Provider errors
//! and usage labels stay English here and are translated by the panel (src/i18n).
use std::sync::atomic::{AtomicU8, Ordering};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Language { En, Fr, Ar, Es, Ja, PtBr, De }

const ALL: [Language; 7] = [Language::En, Language::Fr, Language::Ar, Language::Es, Language::Ja, Language::PtBr, Language::De];
static CURRENT: AtomicU8 = AtomicU8::new(0);

impl Language {
    pub fn parse(id: &str) -> Option<Self> {
        Some(match id { "en" => Self::En, "fr" => Self::Fr, "ar" => Self::Ar, "es" => Self::Es, "ja" => Self::Ja, "pt-BR" => Self::PtBr, "de" => Self::De, _ => return None })
    }
}

pub fn set(language: Language) { CURRENT.store(ALL.iter().position(|item| *item == language).unwrap_or(0) as u8, Ordering::SeqCst); }
pub fn current() -> Language { ALL.get(CURRENT.load(Ordering::SeqCst) as usize).copied().unwrap_or(Language::En) }

pub struct Text {
    pub tray_cached: &'static str,
    pub tray_demo: &'static str,
    pub open: &'static str,
    pub check_updates: &'static str,
    pub quit: &'static str,
    pub update_available: &'static str,
    /// {new} and {current} are version numbers.
    pub update_question: &'static str,
    pub install_restart: &'static str,
    pub later: &'static str,
    pub update_failed: &'static str,
    /// {error} is the updater's own English message.
    pub update_failed_body: &'static str,
    pub up_to_date: &'static str,
    pub up_to_date_body: &'static str,
    pub check_failed: &'static str,
    pub check_failed_body: &'static str,
    pub export_usage: &'static str,
    pub export_preferences: &'static str,
    pub export_diagnostics: &'static str,
    pub export_filter: &'static str,
    pub import_preferences: &'static str,
    pub preferences_filter: &'static str,
    pub notification_title: &'static str,
    pub test_notification_title: &'static str,
    pub weekly: &'static str,
    /// A usage notification: {name} is a provider, {label} a usage window such as "Weekly", {message} one of the notices below.
    pub notice: &'static str,
    pub notice_low: &'static str,
    pub notice_remaining: &'static str,
    pub reset_in: &'static str,
    pub time_units: [&'static str; 3],
    pub notice_threshold: &'static str,
    pub notice_pace_close: &'static str,
    pub notice_pace_risk: &'static str,
    pub notice_reset: &'static str,
}

pub fn text() -> &'static Text { text_for(current()) }

pub(crate) fn text_for(language: Language) -> &'static Text {
    match language { Language::En => &EN, Language::Fr => &FR, Language::Ar => &AR, Language::Es => &ES, Language::Ja => &JA, Language::PtBr => &PT_BR, Language::De => &DE }
}

/// Replaces each {name} placeholder in a template.
pub fn fill(template: &str, values: &[(&str, &str)]) -> String {
    values.iter().fold(template.to_string(), |text, (name, value)| text.replace(&format!("{{{name}}}"), value))
}

const EN: Text = Text {
    tray_cached: " (cached)", tray_demo: "Demo",
    open: "Open MeterLuma",
    check_updates: "Check for updates…",
    quit: "Quit MeterLuma",
    update_available: "Update available",
    update_question: "MeterLuma {new} is available. You have version {current}.\n\nDownload and install it now? MeterLuma restarts to finish the update.",
    install_restart: "Install and restart",
    later: "Later",
    update_failed: "Update failed",
    update_failed_body: "The update could not be installed. {error}",
    up_to_date: "MeterLuma is up to date",
    up_to_date_body: "Version {version} is the latest version.",
    check_failed: "Update check failed",
    check_failed_body: "MeterLuma could not check for updates. {error}",
    export_usage: "Export MeterLuma usage",
    export_preferences: "Export MeterLuma preferences",
    export_diagnostics: "Export MeterLuma diagnostics",
    export_filter: "MeterLuma export",
    import_preferences: "Import MeterLuma preferences",
    preferences_filter: "Preferences JSON",
    notification_title: "MeterLuma usage",
    test_notification_title: "MeterLuma usage (test)", weekly: "Weekly",
    notice: "{name} · {label}: {message}.",
    notice_low: "under 10% allowance left",
    notice_remaining: "{percent}% left", reset_in: "resets in {time}", time_units: ["d", "h", "m"],
    notice_threshold: "your usage threshold was reached",
    notice_pace_close: "usage is close to the limit at the current pace",
    notice_pace_risk: "usage may reach the limit before reset at the current pace",
    notice_reset: "the allowance resets soon",
};

const FR: Text = Text {
    tray_cached: " (en cache)", tray_demo: "Démo",
    open: "Ouvrir MeterLuma",
    check_updates: "Rechercher des mises à jour…",
    quit: "Quitter MeterLuma",
    update_available: "Mise à jour disponible",
    update_question: "MeterLuma {new} est disponible. Vous avez la version {current}.\n\nLa télécharger et l’installer maintenant ? MeterLuma redémarre pour terminer la mise à jour.",
    install_restart: "Installer et redémarrer",
    later: "Plus tard",
    update_failed: "Échec de la mise à jour",
    update_failed_body: "La mise à jour n’a pas pu être installée. {error}",
    up_to_date: "MeterLuma est à jour",
    up_to_date_body: "La version {version} est la plus récente.",
    check_failed: "Échec de la recherche de mises à jour",
    check_failed_body: "MeterLuma n’a pas pu rechercher de mises à jour. {error}",
    export_usage: "Exporter l’utilisation de MeterLuma",
    export_preferences: "Exporter les préférences de MeterLuma",
    export_diagnostics: "Exporter les diagnostics de MeterLuma",
    export_filter: "Export MeterLuma",
    import_preferences: "Importer des préférences MeterLuma",
    preferences_filter: "Préférences JSON",
    notification_title: "Utilisation de MeterLuma",
    test_notification_title: "Utilisation de MeterLuma (test)", weekly: "Hebdomadaire",
    notice: "{name} · {label} : {message}.",
    notice_low: "moins de 10 % du quota restant",
    notice_remaining: "{percent} % restants", reset_in: "réinitialisation dans {time}", time_units: ["j", "h", "min"],
    notice_threshold: "votre seuil d’utilisation est atteint",
    notice_pace_close: "l’utilisation approche de la limite au rythme actuel",
    notice_pace_risk: "l’utilisation pourrait atteindre la limite avant la réinitialisation au rythme actuel",
    notice_reset: "le quota se réinitialise bientôt",
};

const AR: Text = Text {
    tray_cached: " (مخزّن مؤقتًا)", tray_demo: "تجريبي",
    open: "فتح MeterLuma",
    check_updates: "البحث عن تحديثات…",
    quit: "إنهاء MeterLuma",
    update_available: "يتوفر تحديث",
    update_question: "يتوفر MeterLuma {new}. لديك الإصدار {current}.\n\nهل تريد تنزيله وتثبيته الآن؟ يُعاد تشغيل MeterLuma لإكمال التحديث.",
    install_restart: "التثبيت وإعادة التشغيل",
    later: "لاحقًا",
    update_failed: "تعذّر التحديث",
    update_failed_body: "تعذّر تثبيت التحديث. {error}",
    up_to_date: "MeterLuma محدَّث",
    up_to_date_body: "الإصدار {version} هو أحدث إصدار.",
    check_failed: "تعذّر البحث عن تحديثات",
    check_failed_body: "تعذّر على MeterLuma البحث عن تحديثات. {error}",
    export_usage: "تصدير استخدام MeterLuma",
    export_preferences: "تصدير تفضيلات MeterLuma",
    export_diagnostics: "تصدير تشخيصات MeterLuma",
    export_filter: "ملف تصدير MeterLuma",
    import_preferences: "استيراد تفضيلات MeterLuma",
    preferences_filter: "تفضيلات JSON",
    notification_title: "استخدام MeterLuma",
    test_notification_title: "استخدام MeterLuma (اختبار)", weekly: "أسبوعي",
    notice: "{name} · {label}: {message}.",
    notice_low: "تبقّى أقل من 10% من الحصة",
    notice_remaining: "المتبقي {percent}٪", reset_in: "تتجدد الحصة بعد {time}", time_units: ["ي", "س", "د"],
    notice_threshold: "بلغ الاستخدام الحدّ الذي حدّدته",
    notice_pace_close: "يقترب الاستخدام من الحدّ بالوتيرة الحالية",
    notice_pace_risk: "قد يبلغ الاستخدام الحدّ قبل إعادة الضبط بالوتيرة الحالية",
    notice_reset: "تُعاد الحصة قريبًا",
};

const ES: Text = Text {
    tray_cached: " (en caché)", tray_demo: "Demo",
    open: "Abrir MeterLuma",
    check_updates: "Buscar actualizaciones…",
    quit: "Salir de MeterLuma",
    update_available: "Actualización disponible",
    update_question: "MeterLuma {new} está disponible. Tienes la versión {current}.\n\n¿Descargarla e instalarla ahora? MeterLuma se reinicia para terminar la actualización.",
    install_restart: "Instalar y reiniciar",
    later: "Más tarde",
    update_failed: "No se pudo actualizar",
    update_failed_body: "No se pudo instalar la actualización. {error}",
    up_to_date: "MeterLuma está actualizado",
    up_to_date_body: "La versión {version} es la más reciente.",
    check_failed: "No se pudieron buscar actualizaciones",
    check_failed_body: "MeterLuma no pudo buscar actualizaciones. {error}",
    export_usage: "Exportar el uso de MeterLuma",
    export_preferences: "Exportar las preferencias de MeterLuma",
    export_diagnostics: "Exportar los diagnósticos de MeterLuma",
    export_filter: "Exportación de MeterLuma",
    import_preferences: "Importar preferencias de MeterLuma",
    preferences_filter: "Preferencias JSON",
    notification_title: "Uso de MeterLuma",
    test_notification_title: "Uso de MeterLuma (prueba)", weekly: "Semanal",
    notice: "{name} · {label}: {message}.",
    notice_low: "queda menos del 10 % de la cuota",
    notice_remaining: "queda un {percent} %", reset_in: "se restablece en {time}", time_units: ["d", "h", "min"],
    notice_threshold: "se alcanzó tu umbral de uso",
    notice_pace_close: "el uso está cerca del límite al ritmo actual",
    notice_pace_risk: "el uso podría alcanzar el límite antes del restablecimiento al ritmo actual",
    notice_reset: "la cuota se restablece pronto",
};

const JA: Text = Text {
    tray_cached: "（キャッシュ）", tray_demo: "デモ",
    open: "MeterLuma を開く",
    check_updates: "アップデートを確認…",
    quit: "MeterLuma を終了",
    update_available: "アップデートがあります",
    update_question: "MeterLuma {new} を利用できます。現在のバージョンは {current} です。\n\n今すぐダウンロードしてインストールしますか？アップデートを完了するために MeterLuma が再起動します。",
    install_restart: "インストールして再起動",
    later: "後で",
    update_failed: "アップデートに失敗しました",
    update_failed_body: "アップデートをインストールできませんでした。{error}",
    up_to_date: "MeterLuma は最新です",
    up_to_date_body: "バージョン {version} が最新バージョンです。",
    check_failed: "アップデートを確認できませんでした",
    check_failed_body: "MeterLuma はアップデートを確認できませんでした。{error}",
    export_usage: "MeterLuma の使用状況を書き出す",
    export_preferences: "MeterLuma の設定を書き出す",
    export_diagnostics: "MeterLuma の診断情報を書き出す",
    export_filter: "MeterLuma 書き出しファイル",
    import_preferences: "MeterLuma の設定を読み込む",
    preferences_filter: "設定 JSON",
    notification_title: "MeterLuma 使用状況",
    test_notification_title: "MeterLuma 使用状況（テスト）", weekly: "週間",
    notice: "{name} · {label}：{message}。",
    notice_low: "利用枠の残りが 10% 未満です",
    notice_remaining: "残り{percent}%", reset_in: "{time}後にリセット", time_units: ["日", "時間", "分"],
    notice_threshold: "設定した使用量のしきい値に達しました",
    notice_pace_close: "現在のペースでは使用量が上限に近づいています",
    notice_pace_risk: "現在のペースではリセット前に上限に達する可能性があります",
    notice_reset: "まもなく利用枠がリセットされます",
};

const PT_BR: Text = Text {
    tray_cached: " (em cache)", tray_demo: "Demonstração",
    open: "Abrir o MeterLuma",
    check_updates: "Procurar atualizações…",
    quit: "Sair do MeterLuma",
    update_available: "Atualização disponível",
    update_question: "O MeterLuma {new} está disponível. Você tem a versão {current}.\n\nBaixar e instalar agora? O MeterLuma reinicia para concluir a atualização.",
    install_restart: "Instalar e reiniciar",
    later: "Mais tarde",
    update_failed: "Falha na atualização",
    update_failed_body: "Não foi possível instalar a atualização. {error}",
    up_to_date: "O MeterLuma está atualizado",
    up_to_date_body: "A versão {version} é a mais recente.",
    check_failed: "Falha ao procurar atualizações",
    check_failed_body: "O MeterLuma não conseguiu procurar atualizações. {error}",
    export_usage: "Exportar o uso do MeterLuma",
    export_preferences: "Exportar as preferências do MeterLuma",
    export_diagnostics: "Exportar os diagnósticos do MeterLuma",
    export_filter: "Exportação do MeterLuma",
    import_preferences: "Importar preferências do MeterLuma",
    preferences_filter: "Preferências JSON",
    notification_title: "Uso do MeterLuma",
    test_notification_title: "Uso do MeterLuma (teste)", weekly: "Semanal",
    notice: "{name} · {label}: {message}.",
    notice_low: "resta menos de 10% da cota",
    notice_remaining: "{percent}% restantes", reset_in: "reinicia em {time}", time_units: ["d", "h", "min"],
    notice_threshold: "seu limite de uso foi atingido",
    notice_pace_close: "o uso está perto do limite no ritmo atual",
    notice_pace_risk: "o uso pode atingir o limite antes da renovação no ritmo atual",
    notice_reset: "a cota é renovada em breve",
};

const DE: Text = Text {
    tray_cached: " (zwischengespeichert)", tray_demo: "Demo",
    open: "MeterLuma öffnen",
    check_updates: "Nach Updates suchen …",
    quit: "MeterLuma beenden",
    update_available: "Update verfügbar",
    update_question: "MeterLuma {new} ist verfügbar. Sie haben Version {current}.\n\nJetzt herunterladen und installieren? MeterLuma startet neu, um das Update abzuschließen.",
    install_restart: "Installieren und neu starten",
    later: "Später",
    update_failed: "Update fehlgeschlagen",
    update_failed_body: "Das Update konnte nicht installiert werden. {error}",
    up_to_date: "MeterLuma ist auf dem neuesten Stand",
    up_to_date_body: "Version {version} ist die neueste Version.",
    check_failed: "Updatesuche fehlgeschlagen",
    check_failed_body: "MeterLuma konnte nicht nach Updates suchen. {error}",
    export_usage: "MeterLuma-Nutzung exportieren",
    export_preferences: "MeterLuma-Einstellungen exportieren",
    export_diagnostics: "MeterLuma-Diagnose exportieren",
    export_filter: "MeterLuma-Export",
    import_preferences: "MeterLuma-Einstellungen importieren",
    preferences_filter: "Einstellungen (JSON)",
    notification_title: "MeterLuma-Nutzung",
    test_notification_title: "MeterLuma-Nutzung (Test)", weekly: "Wöchentlich",
    notice: "{name} · {label}: {message}.",
    notice_low: "weniger als 10 % des Kontingents übrig",
    notice_remaining: "{percent} % übrig", reset_in: "Zurücksetzung in {time}", time_units: ["T", "Std.", "Min."],
    notice_threshold: "Ihr Nutzungsschwellenwert wurde erreicht",
    notice_pace_close: "die Nutzung liegt beim aktuellen Tempo nahe am Limit",
    notice_pace_risk: "die Nutzung könnte beim aktuellen Tempo vor dem Zurücksetzen das Limit erreichen",
    notice_reset: "das Kontingent wird bald zurückgesetzt",
};

#[cfg(test)]
mod tests {
    use super::*;

    fn all() -> Vec<&'static Text> { vec![&EN, &FR, &AR, &ES, &JA, &PT_BR, &DE] }

    #[test]
    fn every_language_keeps_its_placeholders_and_names_the_app() {
        for text in all() {
            for (template, names) in [(text.update_question, &["{new}", "{current}"][..]), (text.update_failed_body, &["{error}"]), (text.check_failed_body, &["{error}"]), (text.up_to_date_body, &["{version}"]), (text.notice, &["{name}", "{label}", "{message}"])] {
                for name in names { assert_eq!(template.matches(name).count(), 1, "{template}"); }
            }
            assert_ne!(text.notification_title, text.test_notification_title);
            assert!(!text.weekly.is_empty());
            for label in [text.open, text.quit, text.export_usage, text.import_preferences, text.notification_title, text.test_notification_title] { assert!(label.contains("MeterLuma"), "{label}"); }
        }
    }

    #[test]
    fn languages_parse_by_panel_id_and_choose_their_text() {
        assert_eq!(Language::parse("pt-BR"), Some(Language::PtBr));
        assert_eq!(Language::parse("pt"), None);
        // Other tests read the shared language, so this one never changes it.
        assert_eq!(text_for(Language::Ja).quit, "MeterLuma を終了");
        assert_eq!(fill(text_for(Language::Ja).up_to_date_body, &[("version", "0.2.0")]), "バージョン 0.2.0 が最新バージョンです。");
        assert_eq!(fill(text_for(Language::Fr).notice, &[("name", "Codex"), ("label", "Hebdomadaire"), ("message", text_for(Language::Fr).notice_low)]), "Codex · Hebdomadaire : moins de 10 % du quota restant.");
        assert_eq!(text().quit, "Quit MeterLuma");
    }
}
