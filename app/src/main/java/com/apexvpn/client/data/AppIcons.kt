package com.apexvpn.client.data

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import com.apexvpn.client.R

/** 20. Иконка приложения на выбор: каждая — отдельный ярлык запуска (activity-alias). */
object AppIcons {
    /**
     * [preview] — 3.25: HD-иконки рисуются одной картинкой (маленькой копией, чтобы не тратить память),
     * [holiday] — праздничная (метка ❄ в «Оформлении»).
     */
    data class Icon(
        val id: String, val title: String, val alias: String, val background: Int, val foreground: Int,
        val preview: Int = 0, val holiday: Boolean = false,
    ) {
        val hd get() = preview != 0
    }

    /** 3.25. Новые HD-иконки — в «Оформлении» сверху. */
    val hd = listOf(
        Icon("hd_electric", "Электро", "com.apexvpn.client.ui.LauncherHdElectric", 0, 0, preview = R.drawable.apexhd_electric_prev),
        Icon("hd_amethyst", "Аметист", "com.apexvpn.client.ui.LauncherHdAmethyst", 0, 0, preview = R.drawable.apexhd_amethyst_prev),
        Icon("hd_gold", "Золото", "com.apexvpn.client.ui.LauncherHdGold", 0, 0, preview = R.drawable.apexhd_gold_prev),
        Icon("hd_arctic", "Арктика", "com.apexvpn.client.ui.LauncherHdArctic", 0, 0, preview = R.drawable.apexhd_arctic_prev),
        Icon("hd_emerald", "Изумруд", "com.apexvpn.client.ui.LauncherHdEmerald", 0, 0, preview = R.drawable.apexhd_emerald_prev),
        Icon("hd_ruby", "Рубин", "com.apexvpn.client.ui.LauncherHdRuby", 0, 0, preview = R.drawable.apexhd_ruby_prev),
        Icon("hd_magenta", "Маджента", "com.apexvpn.client.ui.LauncherHdMagenta", 0, 0, preview = R.drawable.apexhd_magenta_prev),
        Icon("hd_sunset", "Закат", "com.apexvpn.client.ui.LauncherHdSunset", 0, 0, preview = R.drawable.apexhd_sunset_prev),
        Icon("hd_titanium", "Титан", "com.apexvpn.client.ui.LauncherHdTitanium", 0, 0, preview = R.drawable.apexhd_titanium_prev),
        Icon("hd_ocean", "Океан", "com.apexvpn.client.ui.LauncherHdOcean", 0, 0, preview = R.drawable.apexhd_ocean_prev),
        Icon("hd_sakura", "Сакура", "com.apexvpn.client.ui.LauncherHdSakura", 0, 0, preview = R.drawable.apexhd_sakura_prev),
        Icon("hd_amber", "Янтарь", "com.apexvpn.client.ui.LauncherHdAmber", 0, 0, preview = R.drawable.apexhd_amber_prev),
        Icon("hd_obsidian", "Обсидиан", "com.apexvpn.client.ui.LauncherHdObsidian", 0, 0, preview = R.drawable.apexhd_obsidian_prev),
        Icon("hd_galaxy", "Галактика", "com.apexvpn.client.ui.LauncherHdGalaxy", 0, 0, preview = R.drawable.apexhd_galaxy_prev),
        Icon("hd_cyberpunk", "Киберпанк", "com.apexvpn.client.ui.LauncherHdCyberpunk", 0, 0, preview = R.drawable.apexhd_cyberpunk_prev),
        Icon("hd_aurora", "Аврора", "com.apexvpn.client.ui.LauncherHdAurora", 0, 0, preview = R.drawable.apexhd_aurora_prev),
        Icon("hd_silver", "Серебро", "com.apexvpn.client.ui.LauncherHdSilver", 0, 0, preview = R.drawable.apexhd_silver_prev),
        Icon("hd_cobalt", "Кобальт", "com.apexvpn.client.ui.LauncherHdCobalt", 0, 0, preview = R.drawable.apexhd_cobalt_prev),
        Icon("hd_copper", "Медь", "com.apexvpn.client.ui.LauncherHdCopper", 0, 0, preview = R.drawable.apexhd_copper_prev),
        Icon("hd_hologram", "Голограмма", "com.apexvpn.client.ui.LauncherHdHologram", 0, 0, preview = R.drawable.apexhd_hologram_prev),
        Icon("hd_graphite", "Графит", "com.apexvpn.client.ui.LauncherHdGraphite", 0, 0, preview = R.drawable.apexhd_graphite_prev),
        Icon("hd_crystal", "Кристалл", "com.apexvpn.client.ui.LauncherHdCrystal", 0, 0, preview = R.drawable.apexhd_crystal_prev),
        Icon("hd_plasma", "Плазма", "com.apexvpn.client.ui.LauncherHdPlasma", 0, 0, preview = R.drawable.apexhd_plasma_prev),
        Icon("hd_jade", "Нефрит", "com.apexvpn.client.ui.LauncherHdJade", 0, 0, preview = R.drawable.apexhd_jade_prev),
        Icon("hd_winter", "Зимняя", "com.apexvpn.client.ui.LauncherHdWinter", 0, 0, preview = R.drawable.apexhd_winter_prev, holiday = true),
    )

    /** Прежние иконки (рисуются векторами). */
    val classic = listOf(
        Icon("classic", "APEX", "com.apexvpn.client.ui.LauncherClassic", R.drawable.ic_launcher_background, R.drawable.ic_launcher_foreground),
        Icon("neon", "Неон", "com.apexvpn.client.ui.LauncherNeon", R.drawable.ic_launcher_neon_background, R.drawable.ic_launcher_neon_foreground),
        Icon("light", "Светлая", "com.apexvpn.client.ui.LauncherLight", R.drawable.ic_launcher_light_background, R.drawable.ic_launcher_light_foreground),
        Icon("gold", "Золото", "com.apexvpn.client.ui.LauncherGold", R.drawable.ic_launcher_gold_background, R.drawable.ic_launcher_gold_foreground),
        Icon("terminal", "Терминал", "com.apexvpn.client.ui.LauncherTerminal", R.drawable.ic_launcher_terminal_background, R.drawable.ic_launcher_terminal_foreground),
        // 154. Новые иконки
        Icon("cosmos", "Космос", "com.apexvpn.client.ui.LauncherCosmos", R.drawable.ic_launcher_cosmos_background, R.drawable.ic_launcher_cosmos_foreground),
        Icon("minimal", "Минимал", "com.apexvpn.client.ui.LauncherMinimal", R.drawable.ic_launcher_minimal_background, R.drawable.ic_launcher_minimal_foreground),
        Icon("gradient", "Градиент", "com.apexvpn.client.ui.LauncherGradient", R.drawable.ic_launcher_gradient_background, R.drawable.ic_launcher_gradient_foreground),
        // 3.20. Под новые дизайны
        Icon("sunset", "Закат", "com.apexvpn.client.ui.LauncherSunset", R.drawable.ic_launcher_sunset_background, R.drawable.ic_launcher_sunset_foreground),
        Icon("forest", "Лес", "com.apexvpn.client.ui.LauncherForest", R.drawable.ic_launcher_forest_background, R.drawable.ic_launcher_forest_foreground),
        Icon("arctic", "Арктика", "com.apexvpn.client.ui.LauncherArctic", R.drawable.ic_launcher_arctic_background, R.drawable.ic_launcher_arctic_foreground),
        Icon("mocha", "Мокко", "com.apexvpn.client.ui.LauncherMocha", R.drawable.ic_launcher_mocha_background, R.drawable.ic_launcher_mocha_foreground),
    )

    /** Все иконки: прежние — первыми (порядок для «Старые сверху»), новые — за ними. */
    val all = classic + hd

    fun known(id: String) = all.any { it.id == id }

    /** 3.25.1. Полная HD-картинка (512 px) — для крупного логотипа (первый запуск, «О приложении»). */
    fun full(icon: Icon): Int = fullRes[icon.id] ?: icon.preview
    private val fullRes by lazy {
        mapOf(
            "hd_electric" to R.drawable.apexhd_electric,
            "hd_amethyst" to R.drawable.apexhd_amethyst,
            "hd_gold" to R.drawable.apexhd_gold,
            "hd_arctic" to R.drawable.apexhd_arctic,
            "hd_emerald" to R.drawable.apexhd_emerald,
            "hd_ruby" to R.drawable.apexhd_ruby,
            "hd_magenta" to R.drawable.apexhd_magenta,
            "hd_sunset" to R.drawable.apexhd_sunset,
            "hd_titanium" to R.drawable.apexhd_titanium,
            "hd_ocean" to R.drawable.apexhd_ocean,
            "hd_sakura" to R.drawable.apexhd_sakura,
            "hd_amber" to R.drawable.apexhd_amber,
            "hd_obsidian" to R.drawable.apexhd_obsidian,
            "hd_galaxy" to R.drawable.apexhd_galaxy,
            "hd_cyberpunk" to R.drawable.apexhd_cyberpunk,
            "hd_aurora" to R.drawable.apexhd_aurora,
            "hd_silver" to R.drawable.apexhd_silver,
            "hd_cobalt" to R.drawable.apexhd_cobalt,
            "hd_copper" to R.drawable.apexhd_copper,
            "hd_hologram" to R.drawable.apexhd_hologram,
            "hd_graphite" to R.drawable.apexhd_graphite,
            "hd_crystal" to R.drawable.apexhd_crystal,
            "hd_plasma" to R.drawable.apexhd_plasma,
            "hd_jade" to R.drawable.apexhd_jade,
            "hd_winter" to R.drawable.apexhd_winter,
        )
    }

    /** 3.25. Порядок в «Оформлении»: new — новые сверху, old — старые сверху, name — по названию. */
    fun sorted(mode: String): List<Icon> = when (mode) {
        "old" -> all
        "name" -> all.sortedWith(compareBy<Icon> { it.title.lowercase() }.thenBy { if (it.hd) 0 else 1 })
        else -> hd + classic
    }

    /** 3.25. Какая иконка должна стоять: своя, «для всех» из пульта или праздничная. */
    fun effective(s: Settings = AppSettings.value, cfg: AppConfig.Config = AppConfig.value, now: Long = System.currentTimeMillis()): String =
        Look.icon(mine(s), s.appIconSet, s.holidayLook, cfg.icon, cfg.iconForce, cfg.holidayNow(now), ::known)

    /** 3.25.1. Иконка по умолчанию — новая HD «Электро»: у всех, кто свою не выбирал. */
    const val DEFAULT = "hd_electric"

    /** Иконка человека: выбранная сам или по умолчанию. */
    fun mine(s: Settings): String = if (s.appIconSet && known(s.appIcon)) s.appIcon else DEFAULT

    /**
     * Включает выбранный ярлык и выключает остальные. Приложение при этом не закрывается.
     * [vpnOn] — 20. вариант той же иконки с зелёной точкой (если включено «Иконка показывает статус»).
     */
    fun apply(context: Context, id: String, vpnOn: Boolean = false) {
        val pm = context.packageManager
        val chosen = all.firstOrNull { it.id == id } ?: all.first()
        val target = if (vpnOn) chosen.alias + "On" else chosen.alias
        val every = all.flatMap { listOf(it.alias, it.alias + "On") }
        runCatching {
            val current = ComponentName(context.packageName, target)
            if (pm.getComponentEnabledSetting(current) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED &&
                every.filter { it != target }.none {
                    pm.getComponentEnabledSetting(ComponentName(context.packageName, it)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                }
            ) return
            // Сначала включаем новый — чтобы на мгновение не остаться без иконки
            pm.setComponentEnabledSetting(current, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
            every.filter { it != target }.forEach {
                pm.setComponentEnabledSetting(
                    ComponentName(context.packageName, it),
                    PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    PackageManager.DONT_KILL_APP,
                )
            }
        }
    }

    /** 20. Обновить иконку по состоянию VPN. */
    fun syncStatus(context: Context, vpnOn: Boolean) {
        val s = AppSettings.value
        apply(context, effective(s), vpnOn = s.iconStatus && vpnOn)
    }
}
