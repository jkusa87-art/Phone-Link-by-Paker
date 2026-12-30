package io.github.jkusa87art.phonelink.core

/** Które powiadomienia zostają bez treści: kody jednorazowe i wszystko z aplikacji bankowych. Decyduje telefon, więc kod w ogóle z niego nie wychodzi. */
object Notes {
    private val WORDS = Regex(
        "\\bkod(?!eks|ak|owan)|has[łŁl]|\\bblik|\\bpin\\b|\\botp\\b|\\btan\\b|autoryz|weryfik|uwierzyt|logowani|\\bcode|code\\b|passwor|passcode|verif|authenti|one.?time|kennwort|passwort|mot de passe|c[oó]digo|codice|contrase|\\bclave|senha|wachtwoord|heslo|ověř|overen|overov|код|парол|підтвер|подтвер|kodu|şifre|parola|doğrula|验证|驗證|密码|动态码",
        RegexOption.IGNORE_CASE)
    /** 4–8 cyfr, także z odstępem lub kreską w środku (123 456), oraz krótki ciąg liter z cyframi (G-482913, A1B2C3). */
    private val DIGITS = Regex("(?<!\\d)(?<!\\d[,.:/])(?:\\d{4,8}(?!\\d|[,.:/]\\d)|(?<!\\d[ \\u00a0-])\\d{3}[ \\u00a0-]\\d{3,4}(?![ \\u00a0-]?\\d)|\\d(?:[ -]\\d){3,7}(?![ -]?\\d))")
    private val MIXED = Regex("\\b(?=[A-Z0-9-]*\\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9][A-Z0-9-]{4,11}\\b")
    private val YEAR = Regex("(?:19|20)\\d\\d")
    private val BANK = Regex("bank|pkobp|pekao|\\.ing\\.|\\bing\\b|santander|millennium|millenet|alior|\\bciti|bnp|paribas|credit.?agricole|nestbank|velobank|getin|\\bskok\\b|revolut|paypal|\\bwise\\b|transferwise|n26|sparkasse|monzo|binance|coinbase|kantor|cinkciarz|\\bblik|wallet|portfel|authenticator|mobywatel|obywatel|epuap", RegexOption.IGNORE_CASE)
    fun bank(pkg: String, name: String) = BANK.containsMatchIn(pkg) || BANK.containsMatchIn(name)
    /** sms: domyślna aplikacja SMS; tam wystarczy sama liczba podobna do kodu, bez słowa „kod”. */
    fun secret(text: String, sms: Boolean): Boolean {
        val num = DIGITS.findAll(text).any { !YEAR.matches(it.value) }
        return if (sms) num || (WORDS.containsMatchIn(text) && (MIXED.containsMatchIn(text) || DIGITS.containsMatchIn(text)))
        else WORDS.containsMatchIn(text) && (DIGITS.containsMatchIn(text) || MIXED.containsMatchIn(text))
    }
}
