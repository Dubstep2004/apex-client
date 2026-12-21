package com.apexvpn.client.data

import android.content.Context

/**
 * 3.26. Какие иконки и оформления выбирают — анонимно, раз в день: случайный номер установки,
 * id иконки и оформления. Ни имени, ни номера телефона, ни адресов. Отправляется на адрес бота
 * из пульта (тот же, что у счётчика рекламы); выключается в «Оформлении» и в пульте (функция бота «lookstats»).
 */
object LookStats {
    private val idRe = Regex("^[a-z0-9_]{1,24}$")

    /** Что отправить: своя иконка (или по умолчанию), выбрал ли сам, своё оформление (не праздничное). */
    fun payload(day: String, dev: String, s: Settings): org.json.JSONObject? {
        val icon = AppIcons.mine(s); val design = s.design.id
        if (!idRe.matches(icon) || !idRe.matches(design)) return null
        return org.json.JSONObject().put("day", day).put("dev", dev).put("icon", icon).put("set", s.appIconSet).put("design", design)
    }

    fun report(ctx: Context) {
        val s = AppSettings.value
        val cfg = AppConfig.value
        val url = cfg.adsStatsUrl.takeIf { it.startsWith("https://") } ?: return
        if (!s.shareLook || !cfg.on("lookstats")) return
        val sp = ctx.getSharedPreferences("lookstats", Context.MODE_PRIVATE)
        val day = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
        if (sp.getString("sentDay", "") == day) return
        val dev = sp.getString("dev", "").orEmpty().ifEmpty {
            java.util.UUID.randomUUID().toString().replace("-", "").take(16).also { sp.edit().putString("dev", it).apply() }
        }
        val body = payload(day, dev, s) ?: return
        runCatching {
            val c = java.net.URL(url.trimEnd('/') + "/api/look").openConnection() as java.net.HttpURLConnection
            c.connectTimeout = 10_000; c.readTimeout = 10_000; c.requestMethod = "POST"; c.doOutput = true
            c.setRequestProperty("content-type", "application/json")
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            if (c.responseCode in 200..299) sp.edit().putString("sentDay", day).apply()
            c.disconnect()
        }
    }
}
