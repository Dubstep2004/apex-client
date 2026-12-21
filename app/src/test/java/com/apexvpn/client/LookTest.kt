package com.apexvpn.client

import com.apexvpn.client.data.AppConfigJson
import com.apexvpn.client.data.Look
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

/** 3.25. Иконка «для всех» и праздники из пульта: расписание, «каждый год», автоотключение. */
class LookTest {
    private fun at(y: Int, m: Int, d: Int, h: Int = 12) = Calendar.getInstance().apply { clear(); set(y, m - 1, d, h, 0) }.timeInMillis

    private val newYear = Look.Holiday("ny", "Новый год", at(2026, 12, 20, 0), at(2027, 1, 11, 0), yearly = true, icon = "hd_winter", design = "newyear")

    @Test fun holidayWorksInsideDatesAndSwitchesOffAfter() {
        val once = newYear.copy(yearly = false)
        assertTrue(once.activeAt(at(2026, 12, 25)))
        assertTrue(once.activeAt(at(2027, 1, 5)))
        assertFalse("после даты «до» — выключается сам", once.activeAt(at(2027, 1, 11, 1)))
        assertFalse(once.activeAt(at(2026, 12, 19)))
        assertFalse("разовый на следующий год не повторяется", once.activeAt(at(2027, 12, 25)))
    }

    @Test fun yearlyHolidayRepeatsAcrossNewYear() {
        assertTrue(newYear.activeAt(at(2027, 12, 31)))
        assertTrue(newYear.activeAt(at(2028, 1, 3)))
        assertTrue(newYear.activeAt(at(2025, 12, 22)))
        assertFalse(newYear.activeAt(at(2028, 1, 12)))
        assertFalse(newYear.activeAt(at(2027, 6, 1)))
        assertEquals(at(2028, 1, 11, 0), newYear.endsAt(at(2027, 12, 31)))
        // Один день в году (8 марта)
        val march = Look.Holiday("m8", "8 марта", at(2026, 3, 8, 0), at(2026, 3, 9, 0), yearly = true, icon = "hd_sakura")
        assertTrue(march.activeAt(at(2030, 3, 8, 15)))
        assertFalse(march.activeAt(at(2030, 3, 9, 1)))
    }

    @Test fun disabledDraftAndBrokenHolidaysAreIgnored() {
        val list = listOf(newYear.copy(on = false), newYear.copy(id = "p", preview = true))
        assertNull(Look.holidayNow(list, at(2026, 12, 25)))
        assertEquals("p", Look.holidayNow(list, at(2026, 12, 25), previewer = true)?.id)
        assertFalse(newYear.copy(to = newYear.from).activeAt(at(2026, 12, 25)))
    }

    @Test fun iconPriority() {
        val known = { id: String -> id in setOf("classic", "neon", "hd_winter", "hd_gold") }
        // Праздник важнее всего, если человек не выключил праздники
        assertEquals("hd_winter", Look.icon("neon", true, true, "hd_gold", true, newYear, known))
        assertEquals("neon", Look.icon("neon", true, false, "", false, newYear, known))
        // Иконка «для всех» — только тем, кто свою не выбирал, или принудительно
        assertEquals("hd_gold", Look.icon("classic", false, true, "hd_gold", false, null, known))
        assertEquals("neon", Look.icon("neon", true, true, "hd_gold", false, null, known))
        assertEquals("hd_gold", Look.icon("neon", true, true, "hd_gold", true, null, known))
        // Неизвестная иконка (старое приложение, новая иконка в пульте) — остаётся своя
        assertEquals("neon", Look.icon("neon", false, true, "hd_new", true, newYear.copy(icon = "hd_new2"), known))
        assertEquals("newyear", Look.design(true, newYear) { it == "newyear" })
        assertNull(Look.design(false, newYear) { true })
        assertNull(Look.design(true, newYear) { false })
    }

    @Test fun parsesLookAndPingFromPult() {
        val c = AppConfigJson.parse(
            """{"look":{"icon":"hd_gold","iconForce":true,"holidays":[
              {"id":"ny","name":"Новый год","from":${newYear.from},"to":${newYear.to},"yearly":true,"icon":"hd_winter","design":"newyear"},
              {"id":"bad","from":5,"to":1,"icon":"x"},{"id":"empty","from":1,"to":5}]},
              "ping":{"offline":false,"type":"get"}}""",
        )!!
        assertEquals("hd_gold", c.icon)
        assertTrue(c.iconForce)
        assertEquals(listOf("ny"), c.holidays.map { it.id })
        assertTrue(c.holidays[0].yearly)
        assertFalse(c.pingOffline)
        assertEquals("get", c.pingType)
        val d = AppConfigJson.parse("""{"ping":{"type":"bad"}}""")!!
        assertTrue("по умолчанию GET/HEAD без VPN разрешён", d.pingOffline)
        assertEquals("", d.pingType)
    }
}
