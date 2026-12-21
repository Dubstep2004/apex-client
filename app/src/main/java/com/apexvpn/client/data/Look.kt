package com.apexvpn.client.data

import java.util.Calendar

/**
 * 3.25. Иконка и оформление из пульта: иконка «для всех» и праздники по расписанию.
 * Без Android — проверяется автотестами. Праздник сам выключается после даты «до».
 */
object Look {
    /** Праздник из пульта: с [from] до [to] (мс); [yearly] — каждый год в те же дни. */
    data class Holiday(
        val id: String, val name: String, val from: Long, val to: Long, val yearly: Boolean = false,
        val icon: String = "", val design: String = "", val preview: Boolean = false, val on: Boolean = true,
    ) {
        fun activeAt(now: Long): Boolean {
            if (!on || from <= 0 || to <= from) return false
            if (!yearly) return now in from until to
            // Каждый год: переносим даты на этот год (и прошлый — праздник через Новый год)
            val year = Calendar.getInstance().apply { timeInMillis = now }.get(Calendar.YEAR)
            return (year - 1..year).any { y ->
                val start = shift(from, y)
                var end = shift(to, y + (yearOf(to) - yearOf(from)))
                if (end <= start) end = shift(to, y + 1)
                now in start until end
            }
        }
        /** Когда закончится (для подписи «до 10 января»): ближайший конец после [now]. */
        fun endsAt(now: Long): Long {
            if (!yearly) return to
            val year = Calendar.getInstance().apply { timeInMillis = now }.get(Calendar.YEAR)
            return (year - 1..year + 1).map { y ->
                var end = shift(to, y + (yearOf(to) - yearOf(from)))
                if (end <= shift(from, y)) end = shift(to, y + 1)
                end
            }.filter { it > now }.minOrNull() ?: to
        }
    }

    private fun yearOf(t: Long) = Calendar.getInstance().apply { timeInMillis = t }.get(Calendar.YEAR)
    private fun shift(t: Long, year: Int): Long = Calendar.getInstance().apply {
        timeInMillis = t
        val m = get(Calendar.MONTH); val d = get(Calendar.DAY_OF_MONTH)
        set(Calendar.YEAR, year); set(Calendar.MONTH, m)
        // 29 февраля в невисокосный год — 28-е
        set(Calendar.DAY_OF_MONTH, minOf(d, getActualMaximum(Calendar.DAY_OF_MONTH)))
    }.timeInMillis

    /** Праздник, который идёт сейчас (первый подходящий); черновики — только с кодом предпросмотра. */
    fun holidayNow(list: List<Holiday>, now: Long = System.currentTimeMillis(), previewer: Boolean = false): Holiday? =
        list.firstOrNull { it.activeAt(now) && (!it.preview || previewer) }

    /**
     * Какую иконку поставить: праздничная (если человек не выключил праздники) →
     * иконка «для всех» из пульта (если человек свою не выбирал или «принудительно») → своя.
     */
    fun icon(
        userIcon: String, userChose: Boolean, holidayOn: Boolean,
        cfgIcon: String, cfgForce: Boolean, holiday: Holiday?, known: (String) -> Boolean,
    ): String {
        if (holidayOn && holiday != null && holiday.icon.isNotBlank() && known(holiday.icon)) return holiday.icon
        if (cfgIcon.isNotBlank() && known(cfgIcon) && (cfgForce || !userChose)) return cfgIcon
        return userIcon
    }

    /** Праздничное оформление (id дизайна) или null — своё. */
    fun design(holidayOn: Boolean, holiday: Holiday?, known: (String) -> Boolean): String? =
        holiday?.design?.takeIf { holidayOn && it.isNotBlank() && known(it) }
}
