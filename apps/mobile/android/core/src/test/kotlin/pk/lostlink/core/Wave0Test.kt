package pk.lostlink.core

import kotlin.test.Test
import kotlin.test.assertEquals

/** W0 milestone: the pure :core module compiles and its tests run on the JVM (no phone needed). */
class Wave0Test {
    @Test fun `core module builds and runs tests on the JVM`() {
        assertEquals(1, WIRE_VERSION)
    }
}
