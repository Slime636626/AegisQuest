package app.aegisquest.dpc.bridge

import android.content.res.AssetManager
import android.net.Uri
import android.util.Log
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream
import java.io.IOException

/**
 * Intercepts requests to `http://appassets.aegisquest.local/` and serves bundled
 * Vite ES-module assets directly from `assets/child-launcher/` with proper MIME types
 * and `Access-Control-Allow-Origin: *`, avoiding Chromium's `file://` CORS block.
 */
class LocalAssetWebViewClient(
    private val assets: AssetManager,
) : WebViewClient() {

    override fun shouldInterceptRequest(
        view: WebView?,
        request: WebResourceRequest?,
    ): WebResourceResponse? {
        val uri = request?.url ?: return null
        if (!uri.host.equals(ASSET_HOST, ignoreCase = true)) {
            return super.shouldInterceptRequest(view, request)
        }
        return serveAsset(uri)
    }

    private fun serveAsset(uri: Uri): WebResourceResponse {
        if (isIgnoredFaviconRequest(uri.path)) {
            return WebResourceResponse(
                "image/x-icon",
                "UTF-8",
                204,
                "No Content",
                CORS_HEADERS,
                ByteArrayInputStream(ByteArray(0)),
            )
        }
        val resolvedPath = resolveAssetPath(uri.path)
            ?: return errorResponse(403, "Forbidden", "Path traversal blocked")

        return try {
            val stream = assets.open(resolvedPath)
            val mimeType = guessMimeType(resolvedPath)
            WebResourceResponse(
                mimeType,
                "UTF-8",
                200,
                "OK",
                CORS_HEADERS,
                stream,
            )
        } catch (e: IOException) {
            Log.e(TAG, "Asset not found: $resolvedPath (${e.message})")
            errorResponse(404, "Not Found", "Missing asset: $resolvedPath")
        }
    }

    override fun onReceivedError(
        view: WebView?,
        request: WebResourceRequest?,
        error: WebResourceError?,
    ) {
        val url = request?.url?.toString().orEmpty()
        val desc = error?.description?.toString().orEmpty()
        val code = error?.errorCode ?: -1
        Log.e(TAG, "WebView error code=$code url=$url desc=$desc")
        super.onReceivedError(view, request, error)
    }

    override fun onReceivedHttpError(
        view: WebView?,
        request: WebResourceRequest?,
        errorResponse: WebResourceResponse?,
    ) {
        val url = request?.url?.toString().orEmpty()
        val status = errorResponse?.statusCode ?: -1
        if (!url.contains("/favicon.ico")) {
            Log.e(TAG, "WebView HTTP error status=$status url=$url")
        }
        super.onReceivedHttpError(view, request, errorResponse)
    }

    private fun errorResponse(status: Int, reason: String, body: String): WebResourceResponse =
        WebResourceResponse(
            "text/plain",
            "UTF-8",
            status,
            reason,
            CORS_HEADERS,
            ByteArrayInputStream(body.toByteArray(Charsets.UTF_8)),
        )

    companion object {
        const val TAG = "AegisQuestWebView"
        const val ASSET_HOST = "appassets.aegisquest.local"
        const val ASSET_BASE_URL = "http://$ASSET_HOST/index.html"
        const val ASSET_ROOT_DIR = "child-launcher"

        private val CORS_HEADERS: Map<String, String> = mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Access-Control-Allow-Methods" to "GET, OPTIONS",
            "Access-Control-Allow-Headers" to "*",
            "Cache-Control" to "no-cache",
        )

        fun isIgnoredFaviconRequest(rawPath: String?): Boolean {
            val cleaned = (rawPath ?: "").substringBefore('?').substringBefore('#').trim().lowercase()
            return cleaned == "/favicon.ico" || cleaned == "favicon.ico"
        }

        /**
         * Resolves a URL path under `appassets.aegisquest.local` to a safe Android asset path.
         * Returns `null` if path traversal (`..` or backslash or null byte) is detected.
         */
        fun resolveAssetPath(rawPath: String?): String? {
            val cleaned = (rawPath ?: "/").substringBefore('?').substringBefore('#')
            if (cleaned.contains("..") || cleaned.contains("\\") || cleaned.contains('\u0000')) {
                return null
            }
            val lower = cleaned.lowercase()
            if (lower.contains("%2e%2e")) return null

            val relative = cleaned.trimStart('/')
            val target = if (relative.isEmpty() || relative == "index.html") {
                "index.html"
            } else {
                relative
            }
            return "$ASSET_ROOT_DIR/$target"
        }

        fun guessMimeType(path: String): String {
            val lower = path.lowercase()
            return when {
                lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
                lower.endsWith(".css") -> "text/css"
                lower.endsWith(".svg") -> "image/svg+xml"
                lower.endsWith(".json") -> "application/json"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
                lower.endsWith(".webp") -> "image/webp"
                lower.endsWith(".ico") -> "image/x-icon"
                lower.endsWith(".woff2") -> "font/woff2"
                lower.endsWith(".wasm") -> "application/wasm"
                else -> "application/octet-stream"
            }
        }
    }
}
