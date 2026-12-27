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
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.tasks.await

/**
 * 100% Direct Firebase Auth & Cloud Firestore Client (zero local backend server needed!).
 * - Supports Email/Password + Google Sign-In
 * - Direct Firestore pairing codes (`pairingCodes/{code}`)
 * - Real-time multi-parent & child sync via `addSnapshotListener`
 * - Co-parent email lookup (`coParentEmails`)
 */
class FirebaseClient(private val context: Context) {

    data class AuthResult(
        val ok: Boolean,
        val uid: String? = null,
        val email: String? = null,
        val error: String? = null,
    )

    data class PairingRedeemResult(
        val ok: Boolean,
        val familyId: String? = null,
        val childId: String? = null,
        val familyName: String? = null,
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

    suspend fun verifyParentPassword(
        email: String,
        password: String,
        allowedParentEmails: Set<String>,
    ): AuthResult {
        val normalized = email.trim().lowercase()
        val allowedLower = allowedParentEmails.map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        if (allowedLower.isNotEmpty() && normalized !in allowedLower) {
            return AuthResult(ok = false, error = "Tento e-mail nepatrí k rodičovskému účtu tejto rodiny.")
        }
        return signIn(email, password)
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

    suspend fun syncFamilyState(docId: String, state: FamilyState): Result<Unit> {
        val db = firestore ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        val uid = currentUid()
        return runCatching {
            val payload = hashMapOf<String, Any>(
                "stateJson" to AegisLocalStore.toJsonString(state),
                "familyName" to state.familyName,
                "parentEmail" to state.parentEmail,
                "coParentEmails" to state.coParentEmails,
                "totpSecret" to state.totpSecret,
                "updatedAtMs" to System.currentTimeMillis(),
            )
            if (uid != null && docId == uid) {
                payload["ownerUid"] = uid
            }
            db.collection(COLLECTION_FAMILIES)
                .document(docId)
                .set(payload, SetOptions.merge())
                .await()
            Unit
        }
    }

    suspend fun loadFamilyState(docId: String): FamilyState? {
        val db = firestore ?: return null
        return runCatching {
            val snap = db.collection(COLLECTION_FAMILIES).document(docId).get().await()
            val raw = snap.getString("stateJson") ?: return null
            AegisLocalStore.fromJsonString(raw)
        }.onFailure { e ->
            Log.w(TAG, "loadFamilyState failed", e)
        }.getOrNull()
    }

    /**
     * Finds the family doc for a parent: checks direct docId == uid first,
     * then queries `coParentEmails` array-contains for multi-parent access.
     */
    suspend fun findFamilyForParent(uid: String, email: String): Pair<String, FamilyState>? {
        loadFamilyState(uid)?.let { if (it.isConfigured) return uid to it }
        val db = firestore ?: return null
        val normalizedEmail = email.trim().lowercase()
        if (normalizedEmail.isEmpty()) return null
        return runCatching {
            val q = db.collection(COLLECTION_FAMILIES)
                .whereArrayContains("coParentEmails", normalizedEmail)
                .limit(1)
                .get()
                .await()
            val doc = q.documents.firstOrNull() ?: return null
            val raw = doc.getString("stateJson") ?: return null
            doc.id to AegisLocalStore.fromJsonString(raw)
        }.onFailure { e ->
            Log.w(TAG, "findFamilyForParent co-parent lookup failed", e)
        }.getOrNull()
    }

    fun observeFamilyState(docId: String, onUpdate: (FamilyState) -> Unit): ListenerRegistration? {
        val db = firestore ?: return null
        if (docId.isBlank()) return null
        return db.collection(COLLECTION_FAMILIES)
            .document(docId)
            .addSnapshotListener { snap, error ->
                if (error != null || snap == null || !snap.exists()) return@addSnapshotListener
                val raw = snap.getString("stateJson") ?: return@addSnapshotListener
                runCatching { onUpdate(AegisLocalStore.fromJsonString(raw)) }
            }
    }

    suspend fun publishPairingCode(
        code: String,
        familyId: String,
        childId: String,
        familyName: String,
    ): Result<Unit> {
        val db = firestore ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        val uid = currentUid() ?: return Result.failure(IllegalStateException("Not authenticated"))
        val normalized = code.trim().uppercase()
        return runCatching {
            val payload = hashMapOf(
                "code" to normalized,
                "familyId" to familyId,
                "ownerUid" to uid,
                "childId" to childId,
                "familyName" to familyName,
                "createdAtMs" to System.currentTimeMillis(),
            )
            db.collection(COLLECTION_PAIRING_CODES)
                .document(normalized)
                .set(payload, SetOptions.merge())
                .await()
            Unit
        }
    }

    suspend fun redeemPairingCode(code: String): PairingRedeemResult {
        val firebaseAuth = auth ?: return PairingRedeemResult(ok = false, error = "Firebase nie je dostupný.")
        val db = firestore ?: return PairingRedeemResult(ok = false, error = "Firestore nie je dostupný.")
        val normalized = code.trim().uppercase()
        return runCatching {
            if (firebaseAuth.currentUser == null) {
                firebaseAuth.signInAnonymously().await()
            }
            val uid = firebaseAuth.currentUser?.uid
                ?: return PairingRedeemResult(ok = false, error = "Nepodarilo sa overiť zariadenie.")
            val snap = db.collection(COLLECTION_PAIRING_CODES).document(normalized).get().await()
            if (!snap.exists()) {
                return PairingRedeemResult(ok = false, error = "Párovací kód nebol nájdený.")
            }
            val familyDocId = snap.getString("familyId")?.ifBlank { snap.getString("ownerUid") }
                ?: return PairingRedeemResult(ok = false, error = "Párovací kód je neplatný.")
            val childId = snap.getString("childId").orEmpty()
            val familyName = snap.getString("familyName").orEmpty()
            // Register child UID + pairing code proof for strict direct Firestore rules
            runCatching {
                db.collection(COLLECTION_FAMILIES).document(familyDocId)
                    .update(
                        mapOf(
                            "pairedChildUids" to FieldValue.arrayUnion(uid),
                            "lastPairingCode" to normalized,
                            "updatedAtMs" to System.currentTimeMillis(),
                        ),
                    )
                    .await()
            }
            PairingRedeemResult(
                ok = true,
                familyId = familyDocId,
                childId = childId.ifBlank { null },
                familyName = familyName.ifBlank { null },
            )
        }.getOrElse { e ->
            Log.w(TAG, "redeemPairingCode failed", e)
            PairingRedeemResult(ok = false, error = e.localizedMessage ?: "Párovanie zlyhalo.")
        }
    }

    suspend fun deleteFamilyData(docId: String): Result<Unit> {
        val db = firestore ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return runCatching {
            db.collection(COLLECTION_FAMILIES).document(docId).delete().await()
            Unit
        }
    }

    fun exportFamilyJson(state: FamilyState): String = AegisLocalStore.toJsonString(state)

    companion object {
        private const val TAG = "AegisFirebaseClient"
        private const val COLLECTION_FAMILIES = "families"
        private const val COLLECTION_PAIRING_CODES = "pairingCodes"
    }
}
