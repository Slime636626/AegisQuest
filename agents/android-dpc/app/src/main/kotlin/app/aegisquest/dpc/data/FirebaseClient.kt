package app.aegisquest.dpc.data

import android.app.Activity
import android.content.Context
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import app.aegisquest.dpc.domain.FamilyState
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.OAuthProvider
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

    suspend fun signInWithGoogle(activity: Activity): AuthResult {
        val firebaseAuth = auth ?: return AuthResult(
            ok = false,
            error = "Firebase nie je nakonfigurovaný (chýba google-services.json).",
        )

        val webClientIdResId = context.resources.getIdentifier(
            "default_web_client_id",
            "string",
            context.packageName,
        )
        val webClientId = if (webClientIdResId != 0) {
            runCatching { context.getString(webClientIdResId) }.getOrDefault("").trim()
        } else {
            ""
        }

        if (webClientId.isNotBlank()) {
            try {
                val credentialManager = CredentialManager.create(activity)
                val googleIdOption = GetGoogleIdOption.Builder()
                    .setServerClientId(webClientId)
                    .setFilterByAuthorizedAccounts(false)
                    .setAutoSelectEnabled(false)
                    .build()
                val request = GetCredentialRequest.Builder()
                    .addCredentialOption(googleIdOption)
                    .build()
                val response = credentialManager.getCredential(activity, request)
                val credential = response.credential
                if (credential is CustomCredential &&
                    credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                ) {
                    val googleToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                    val firebaseCred = GoogleAuthProvider.getCredential(googleToken, null)
                    val result = firebaseAuth.signInWithCredential(firebaseCred).await()
                    val user = result.user
                    return AuthResult(ok = user != null, uid = user?.uid, email = user?.email)
                }
            } catch (_: GetCredentialCancellationException) {
                return AuthResult(ok = false, error = "Prihlásenie cez Google bolo zrušené.")
            } catch (e: Exception) {
                val shouldFallback = e is NoCredentialException ||
                    e is GetCredentialUnsupportedException ||
                    e is GetCredentialProviderConfigurationException
                if (!shouldFallback) {
                    Log.w(TAG, "Credential Manager Google Sign-In failed, falling back to OAuthProvider", e)
                }
            }
        }

        // Fallback: Firebase Auth web-based OAuth provider flow
        return runCatching {
            val provider = OAuthProvider.newBuilder("google.com").build()
            val result = firebaseAuth.startActivityForSignInWithProvider(activity, provider).await()
            val user = result.user
            AuthResult(ok = user != null, uid = user?.uid, email = user?.email)
        }.getOrElse { e ->
            Log.w(TAG, "OAuthProvider Google Sign-In failed", e)
            AuthResult(ok = false, error = e.localizedMessage ?: "Prihlásenie cez Google zlyhalo.")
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
