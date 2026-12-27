package app.aegisquest.dpc

import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.ui.screens.OnboardingDecision
import app.aegisquest.dpc.ui.screens.OnboardingFlowHelper
import app.aegisquest.dpc.ui.screens.OnboardingStep
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class OnboardingFlowTest {

    @Test
    fun `initial step is PARENT_AUTH and CHILD_PAIR step is removed`() {
        assertEquals(OnboardingStep.PARENT_AUTH, OnboardingFlowHelper.initialStep())
        val stepNames = OnboardingStep.entries.map { it.name }
        assertEquals(
            listOf("PARENT_AUTH", "SELECT_DEVICE_ROLE", "SETUP_FAMILY_OR_CHILD"),
            stepNames,
        )
        assertFalse(stepNames.contains("CHILD_PAIR"))
        assertFalse(stepNames.contains("WELCOME"))
    }

    @Test
    fun `after parent auth always advances to SELECT_DEVICE_ROLE`() {
        assertEquals(OnboardingStep.SELECT_DEVICE_ROLE, OnboardingFlowHelper.afterParentAuth())
    }

    @Test
    fun `PARENT_ONLY_DEVICE finishes immediately when family exists`() {
        val decision = OnboardingFlowHelper.onSelectDeviceRole(
            selectedRole = DeviceRole.PARENT_ONLY_DEVICE,
            existingFamilyName = "Naša rodina",
            existingChildCount = 1,
        )
        assertEquals(
            OnboardingDecision.Finish(
                role = DeviceRole.PARENT_ONLY_DEVICE,
                mode = AppMode.PARENT_DASHBOARD,
            ),
            decision,
        )
    }

    @Test
    fun `PARENT_ONLY_DEVICE advances to SETUP_FAMILY_OR_CHILD when no family exists`() {
        val decision = OnboardingFlowHelper.onSelectDeviceRole(
            selectedRole = DeviceRole.PARENT_ONLY_DEVICE,
            existingFamilyName = "",
            existingChildCount = 0,
        )
        assertEquals(
            OnboardingDecision.Advance(
                nextStep = OnboardingStep.SETUP_FAMILY_OR_CHILD,
                targetRole = DeviceRole.PARENT_ONLY_DEVICE,
            ),
            decision,
        )
    }

    @Test
    fun `CHILD_DEVICE always advances to SETUP_FAMILY_OR_CHILD and targets CHILD_LAUNCHER`() {
        val withFamily = OnboardingFlowHelper.onSelectDeviceRole(
            selectedRole = DeviceRole.CHILD_DEVICE,
            existingFamilyName = "Naša rodina",
            existingChildCount = 2,
        )
        assertEquals(
            OnboardingDecision.Advance(
                nextStep = OnboardingStep.SETUP_FAMILY_OR_CHILD,
                targetRole = DeviceRole.CHILD_DEVICE,
            ),
            withFamily,
        )

        val withoutFamily = OnboardingFlowHelper.onSelectDeviceRole(
            selectedRole = DeviceRole.CHILD_DEVICE,
            existingFamilyName = "",
            existingChildCount = 0,
        )
        assertEquals(
            OnboardingDecision.Advance(
                nextStep = OnboardingStep.SETUP_FAMILY_OR_CHILD,
                targetRole = DeviceRole.CHILD_DEVICE,
            ),
            withoutFamily,
        )

        assertEquals(
            AppMode.CHILD_LAUNCHER,
            OnboardingFlowHelper.targetModeForRole(DeviceRole.CHILD_DEVICE),
        )
        assertEquals(
            AppMode.PARENT_DASHBOARD,
            OnboardingFlowHelper.targetModeForRole(DeviceRole.PARENT_ONLY_DEVICE),
        )
    }
}
