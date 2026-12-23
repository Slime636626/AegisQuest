package app.aegisquest.dpc.data

import android.content.Context
import android.util.Log
import app.aegisquest.dpc.domain.FamilyState
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.tasks.await

/**
 * Production Firebase Auth & Firestore client.
 * Safely checks whether FirebaseApp is initialized (via google-services.json) so
 * offline environments and unit tests degrade gracefully without crashing.
 */
class FirebaseClient(private val context: Context) {

    data class AuthResult(
        val ok: Boolean,
        val uid: String? = null,
        val email: String? = null,
        val error: String? = null,
    )

    private val isInitialized: Boolean by lazy {
        runCatching {
            if (FirebaseApp.getApps(context).isEmpty()) {
                FirebaseApp.initializeApp(context) != null
            } else {
                true
            }
        }.getOrDefault(false)
    }

    private val auth: FirebaseAuth?
        get() = if (isInitialized) runCatching { FirebaseAuth.getInstance() }.getOrNull() else null

    private val firestore: FirebaseFirestore?
        get() = if (isInitialized) runCatching { FirebaseFirestore.getInstance() }.getOrNull() else null

    fun isAvailable(): Boolean = auth != null

    fun currentUid(): String? = auth?.currentUser?.uid

    fun currentUserEmail(): String? = auth?.currentUser?.email

    suspend fun signIn(email: String, password: String): AuthResult {
        val firebaseAuth = auth ?: return AuthResult(
            ok = false,
            error = "Firebase nie je nakonfigurovaný (chýba google-services.json).",
        )
        return runCatching {
            val result = firebaseAuth.signInWithEmailAndPassword(email.trim(), password).await()
            val user = result.user
            AuthResult(ok = user != null, uid = user?.uid, email = user?.email)
        }.getOrElse { e ->
            Log.w(TAG, "signIn failed", e)
            AuthResult(ok = false, error = e.localizedMessage ?: "Prihlásenie zlyhalo.")
        }
    }

    suspend fun register(email: String, password: String): AuthResult {
        val firebaseAuth = auth ?: return AuthResult(
            ok = false,
            error = "Firebase nie je nakonfigurovaný (chýba google-services.json).",
        )
        return runCatching {
            val result = firebaseAuth.createUserWithEmailAndPassword(email.trim(), password).await()
            val user = result.user
            AuthResult(ok = user != null, uid = user?.uid, email = user?.email)
        }.getOrElse { e ->
            Log.w(TAG, "register failed", e)
            AuthResult(ok = false, error = e.localizedMessage ?: "Registrácia zlyhala.")
        }
    }

    fun signOut() {
        runCatching { auth?.signOut() }
    }

    suspend fun syncFamilyState(uid: String, state: FamilyState): Result<Unit> {
        val db = firestore ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return runCatching {
            val payload = hashMapOf(
                "stateJson" to AegisLocalStore.toJsonString(state),
                "familyName" to state.familyName,
                "parentEmail" to state.parentEmail,
                "updatedAtMs" to System.currentTimeMillis(),
            )
            db.collection(COLLECTION_FAMILIES)
                .document(uid)
                .set(payload, SetOptions.merge())
                .await()
            Unit
        }
    }

    suspend fun loadFamilyState(uid: String): FamilyState? {
        val db = firestore ?: return null
        return runCatching {
            val snap = db.collection(COLLECTION_FAMILIES).document(uid).get().await()
            val raw = snap.getString("stateJson") ?: return null
            AegisLocalStore.fromJsonString(raw)
        }.onFailure { e ->
            Log.w(TAG, "loadFamilyState failed", e)
        }.getOrNull()
    }

    suspend fun deleteFamilyData(uid: String): Result<Unit> {
        val db = firestore ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return runCatching {
            db.collection(COLLECTION_FAMILIES).document(uid).delete().await()
            Unit
        }
    }

    fun exportFamilyJson(state: FamilyState): String = AegisLocalStore.toJsonString(state)

    companion object {
        private const val TAG = "AegisFirebaseClient"
        private const val COLLECTION_FAMILIES = "families"
    }
}
