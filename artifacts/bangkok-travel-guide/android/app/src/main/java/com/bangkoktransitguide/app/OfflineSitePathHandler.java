package com.bangkoktransitguide.app;

import android.content.res.AssetManager;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceResponse;

import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLConnection;
import java.util.HashMap;
import java.util.Map;

final class OfflineSitePathHandler implements WebViewAssetLoader.PathHandler {
    private final AssetManager assets;

    OfflineSitePathHandler(AssetManager assets) {
        this.assets = assets;
    }

    @Override
    public WebResourceResponse handle(String requestedPath) {
        String path = requestedPath == null ? "" : requestedPath.replace('\\', '/');
        while (path.startsWith("/")) path = path.substring(1);
        if (path.contains("../") || path.equals("..")) {
            return error(400, "Bad Request", "Invalid asset path.");
        }
        if (path.equals("api") || path.startsWith("api/")) {
            return error(503, "Service Unavailable", "This feature needs an internet connection.");
        }

        String selectedPath = path.isEmpty() ? "index.html" : path;
        InputStream stream = open(selectedPath);
        if (stream == null) {
            stream = open(selectedPath + "/index.html");
            if (stream != null) selectedPath += "/index.html";
        }
        if (stream == null && !selectedPath.contains(".")) {
            selectedPath = "index.html";
            stream = open(selectedPath);
        }
        if (stream == null) {
            return error(404, "Not Found", "This page is not included in the offline app.");
        }

        String mimeType = URLConnection.guessContentTypeFromName(selectedPath);
        if (mimeType == null) {
            String extension = MimeTypeMap.getFileExtensionFromUrl(selectedPath);
            mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
        }
        if (mimeType == null) mimeType = "application/octet-stream";
        String encoding = mimeType.startsWith("text/") || mimeType.contains("javascript")
                || mimeType.contains("json") || mimeType.contains("svg")
                ? "UTF-8"
                : null;
        return new WebResourceResponse(mimeType, encoding, stream);
    }

    private InputStream open(String path) {
        try {
            return assets.open(path, AssetManager.ACCESS_STREAMING);
        } catch (IOException ignored) {
            return null;
        }
    }

    private WebResourceResponse error(int status, String reason, String message) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse(
                "text/plain",
                "UTF-8",
                status,
                reason,
                headers,
                new ByteArrayInputStream(message.getBytes(java.nio.charset.StandardCharsets.UTF_8))
        );
    }
}
