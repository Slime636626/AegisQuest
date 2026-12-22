package app.aegisquest.dpc

import android.app.Application

class AegisQuestApp : Application() {
    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    companion object {
        @Volatile
        var instance: AegisQuestApp? = null
            private set
    }
}
