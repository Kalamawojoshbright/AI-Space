package ug.aispace.companion;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.DownloadListener;
import android.webkit.SafeBrowsingResponse;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class MainActivity extends Activity {
    private static final String AI_SPACE_URL = "https://ai-space-6xp.pages.dev/";
    private static final String AI_SPACE_ORIGIN = "https://ai-space-6xp.pages.dev";
    private static final String PREFS = "browser_permissions";
    private static final int BLUE = Color.rgb(40, 93, 143);

    private WebView aiSpaceView;
    private WebView browserView;
    private EditText addressInput;
    private TextView statusText;
    private Button aiTabButton;
    private Button browserTabButton;
    private ResultCallback pendingPageCallback;
    private boolean nativeBridgeAvailable = false;

    private interface ResultCallback {
        void success(JSONObject value);
        void failure(String message);
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        buildUi();
        configureWebViews();
        configureNativeBridge();
        aiSpaceView.loadUrl(AI_SPACE_URL);
        showAiSpaceTab();
    }

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(246, 248, 251));

        LinearLayout tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setPadding(dp(10), dp(8), dp(10), dp(6));
        aiTabButton = button("AI Space");
        browserTabButton = button("Browser");
        tabs.addView(aiTabButton, new LinearLayout.LayoutParams(0, dp(44), 1));
        tabs.addView(browserTabButton, new LinearLayout.LayoutParams(0, dp(44), 1));
        root.addView(tabs);

        LinearLayout browserControls = new LinearLayout(this);
        browserControls.setOrientation(LinearLayout.HORIZONTAL);
        browserControls.setPadding(dp(10), dp(2), dp(10), dp(8));
        addressInput = new EditText(this);
        addressInput.setSingleLine(true);
        addressInput.setTextSize(14);
        addressInput.setHint("https://website.example");
        addressInput.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        browserControls.addView(addressInput, new LinearLayout.LayoutParams(0, dp(46), 1));
        Button go = button("Go");
        browserControls.addView(go, new LinearLayout.LayoutParams(dp(62), dp(46)));
        Button reset = button("Reset");
        browserControls.addView(reset, new LinearLayout.LayoutParams(dp(72), dp(46)));
        root.addView(browserControls);
        reset.setOnClickListener(v -> clearBrowserPermissions());

        statusText = new TextView(this);
        statusText.setText("Loading AI Space…");
        statusText.setTextColor(Color.DKGRAY);
        statusText.setTextSize(12);
        statusText.setPadding(dp(12), dp(3), dp(12), dp(7));
        root.addView(statusText);

        FrameLayout frame = new FrameLayout(this);
        aiSpaceView = new WebView(this);
        browserView = new WebView(this);
        frame.addView(aiSpaceView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        frame.addView(browserView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(frame, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        setContentView(root);
        aiTabButton.setOnClickListener(v -> showAiSpaceTab());
        browserTabButton.setOnClickListener(v -> showBrowserTab());
        go.setOnClickListener(v -> openBrowserUrl(addressInput.getText().toString(), new ResultCallback() {
            @Override public void success(JSONObject value) { statusText.setText("Browser ready · " + value.optString("origin")); }
            @Override public void failure(String message) { statusText.setText(message); }
        }));
    }

    private Button button(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(14);
        b.setTextColor(Color.WHITE);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(BLUE));
        return b;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void configureWebViews() {
        configureWebView(aiSpaceView);
        configureWebView(browserView);

        aiSpaceView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (AI_SPACE_ORIGIN.equals(originOf(uri))) return false;
                openBrowserUrl(uri.toString(), new ResultCallback() {
                    @Override public void success(JSONObject value) { statusText.setText("Opened " + value.optString("origin")); }
                    @Override public void failure(String message) { statusText.setText(message); }
                });
                return true;
            }
        });

        browserView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String origin = originOf(uri);
                if (!"https".equalsIgnoreCase(uri.getScheme())) return true;
                if (isOriginAllowed(origin)) return false;
                requestOriginPermission(uri.toString(), () -> view.loadUrl(uri.toString()),
                        () -> Toast.makeText(MainActivity.this, "Website access declined", Toast.LENGTH_SHORT).show());
                return true;
            }

            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (url != null && url.startsWith("about:")) return;
                String origin = originOf(Uri.parse(url));
                if (origin != null && !isOriginAllowed(origin)) {
                    view.stopLoading();
                    requestOriginPermission(url, () -> view.loadUrl(url),
                            () -> statusText.setText("Website access declined."));
                }
            }

            @Override public void onPageFinished(WebView view, String url) {
                addressInput.setText(url);
                statusText.setText("Browser · " + originOf(Uri.parse(url)));
                if (pendingPageCallback != null) {
                    ResultCallback callback = pendingPageCallback;
                    pendingPageCallback = null;
                    browserView.postDelayed(() -> readPage(callback), 450);
                }
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && pendingPageCallback != null) {
                    ResultCallback callback = pendingPageCallback;
                    pendingPageCallback = null;
                    callback.failure("Website could not be loaded: " + error.getDescription());
                }
            }
        });

        DownloadListener blockDownloads = (url, userAgent, contentDisposition, mimeType, contentLength) ->
                Toast.makeText(this, "Downloads are not enabled in this companion.", Toast.LENGTH_LONG).show();
        aiSpaceView.setDownloadListener(blockDownloads);
        browserView.setDownloadListener(blockDownloads);
    }

    private void configureWebView(WebView view) {
        android.webkit.WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 26) settings.setSafeBrowsingEnabled(true);
        view.setWebChromeClient(new WebChromeClient());
    }

    private void configureNativeBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            statusText.setText("This Android System WebView is too old for the secure AI Space browser bridge. Update Android System WebView.");
            return;
        }
        WebViewCompat.addWebMessageListener(
                aiSpaceView,
                "AI_SPACE_NATIVE",
                Collections.singleton(AI_SPACE_ORIGIN),
                (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                    if (!isMainFrame || sourceOrigin == null ||
                            !AI_SPACE_ORIGIN.equals(sourceOrigin.toString())) return;
                    handleBridgeMessage(message, replyProxy);
                });
        nativeBridgeAvailable = true;
    }

    private void handleBridgeMessage(WebMessageCompat message, JavaScriptReplyProxy replyProxy) {
        String id = "";
        try {
            JSONObject request = new JSONObject(message.getData());
            id = request.optString("id", "");
            String action = request.optString("action", "");
            JSONObject args = request.optJSONObject("args");
            if (args == null) args = new JSONObject();
            final String requestId = id;
            runBrowserAction(action, args, new ResultCallback() {
                @Override public void success(JSONObject value) {
                    postBridgeReply(replyProxy, requestId, true, value, null);
                }
                @Override public void failure(String error) {
                    postBridgeReply(replyProxy, requestId, false, null, error);
                }
            });
        } catch (Exception error) {
            postBridgeReply(replyProxy, id, false, null, error.getMessage());
        }
    }

    private void postBridgeReply(JavaScriptReplyProxy proxy, String id, boolean ok, JSONObject result, String error) {
        try {
            JSONObject response = new JSONObject();
            response.put("id", id);
            response.put("ok", ok);
            if (ok) response.put("result", result == null ? new JSONObject() : result);
            else response.put("error", error == null ? "Browser action failed." : error);
            proxy.postMessage(response.toString());
        } catch (Exception ignored) { }
    }

    private void runBrowserAction(String action, JSONObject args, ResultCallback callback) {
        try {
            switch (action) {
                case "connection_status": {
                    String url = browserView.getUrl();
                    JSONObject result = new JSONObject();
                    result.put("connected", url != null && url.startsWith("https://") && isOriginAllowed(originOf(Uri.parse(url))));
                    result.put("tabId", 1);
                    if (url != null) {
                        result.put("url", url);
                        result.put("origin", originOf(Uri.parse(url)));
                    }
                    callback.success(result);
                    return;
                }
                case "list_tabs": {
                    JSONArray tabs = new JSONArray();
                    String url = browserView.getUrl();
                    if (url != null && isOriginAllowed(originOf(Uri.parse(url)))) {
                        JSONObject tab = new JSONObject();
                        tab.put("tabId", 1);
                        tab.put("url", url);
                        tab.put("title", browserView.getTitle());
                        tab.put("origin", originOf(Uri.parse(url)));
                        tabs.put(tab);
                    }
                    JSONObject result = new JSONObject();
                    result.put("tabs", tabs);
                    callback.success(result);
                    return;
                }
                case "read_page":
                    readPage(callback);
                    return;
                case "open_page":
                    openBrowserUrl(args.optString("url", ""), callback);
                    return;
                case "search_web": {
                    String query = args.optString("query", "").trim();
                    if (query.isEmpty()) throw new IllegalArgumentException("Enter a search query.");
                    String search = "https://www.google.com/search?q=" +
                            URLEncoder.encode(query, StandardCharsets.UTF_8.name());
                    openBrowserUrl(search, callback);
                    return;
                }
                case "navigate_same_site": {
                    String current = browserView.getUrl();
                    if (current == null) throw new IllegalStateException("Open a website first.");
                    Uri base = Uri.parse(current);
                    Uri target = Uri.parse(args.optString("url", ""));
                    if (target.getScheme() == null) target = Uri.parse(base.getScheme() + "://" + base.getAuthority() + (args.optString("url", "").startsWith("/") ? "" : "/") + args.optString("url", ""));
                    if (!originOf(base).equals(originOf(target))) throw new SecurityException("Navigation is limited to the current website origin.");
                    openBrowserUrl(target.toString(), callback);
                    return;
                }
                case "click_link":
                    clickSameOriginLink(args.optString("href", ""), callback);
                    return;
                default:
                    throw new IllegalArgumentException("Unsupported browser action: " + action);
            }
        } catch (Exception error) {
            callback.failure(error.getMessage() == null ? "Browser action failed." : error.getMessage());
        }
    }

    private void openBrowserUrl(String rawUrl, ResultCallback callback) {
        final Uri uri;
        try {
            uri = validatePublicHttpsUrl(rawUrl);
        } catch (Exception error) {
            callback.failure(error.getMessage());
            return;
        }
        requestOriginPermission(uri.toString(),
                () -> loadBrowserPage(uri.toString(), callback),
                () -> callback.failure("You declined access to " + originOf(uri) + "."));
    }

    private void loadBrowserPage(String url, ResultCallback callback) {
        pendingPageCallback = callback;
        addressInput.setText(url);
        showBrowserTab();
        browserView.loadUrl(url);
    }

    private void readPage(ResultCallback callback) {
        if (browserView.getUrl() == null || !isOriginAllowed(originOf(Uri.parse(browserView.getUrl())))) {
            callback.failure("No visitor-authorized website is open in the browser companion.");
            return;
        }
        String script = "(function(){const links=Array.from(document.querySelectorAll('a[href]'))" +
                ".filter(a=>(a.innerText||a.getAttribute('aria-label')||'').trim())" +
                ".slice(0,80).map(a=>({text:(a.innerText||a.getAttribute('aria-label')||'').trim().slice(0,160),href:a.href}));" +
                "return JSON.stringify({title:document.title,url:location.href,origin:location.origin," +
                "text:(document.body&&document.body.innerText||'').slice(0,12000),links:links});})()";
        browserView.evaluateJavascript(script, raw -> {
            try {
                JSONObject value = parseJsObject(raw);
                value.put("tabId", 1);
                callback.success(value);
            } catch (Exception error) {
                callback.failure("Could not read visible page content: " + error.getMessage());
            }
        });
    }

    private void clickSameOriginLink(String href, ResultCallback callback) {
        if (browserView.getUrl() == null || !isOriginAllowed(originOf(Uri.parse(browserView.getUrl())))) {
            callback.failure("Open a visitor-authorized website first.");
            return;
        }
        String script = "(function(){const target=new URL(" + JSONObject.quote(href) + ",location.href);" +
                "if(target.origin!==location.origin)return JSON.stringify({error:'Cross-origin link clicks are blocked.'});" +
                "const a=Array.from(document.querySelectorAll('a[href]')).find(x=>x.href===target.href);" +
                "if(!a)return JSON.stringify({error:'The exact link was not found on this page.'});" +
                "a.click();return JSON.stringify({clicked:true,href:target.href});})()";
        browserView.evaluateJavascript(script, raw -> {
            try {
                JSONObject result = parseJsObject(raw);
                if (result.has("error")) {
                    callback.failure(result.optString("error"));
                    return;
                }
                browserView.postDelayed(() -> readPage(callback), 650);
            } catch (Exception error) {
                callback.failure("Could not click the requested link: " + error.getMessage());
            }
        });
    }

    private JSONObject parseJsObject(String raw) throws Exception {
        Object value = new JSONTokener(raw == null ? "{}" : raw).nextValue();
        if (value instanceof String) value = new JSONTokener((String) value).nextValue();
        if (value instanceof JSONObject) return (JSONObject) value;
        throw new JSONException("The browser returned an unexpected page result.");
    }

    private Uri validatePublicHttpsUrl(String raw) {
        Uri uri = Uri.parse(raw == null ? "" : raw.trim());
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null ||
                uri.getUserInfo() != null) throw new IllegalArgumentException("Only public HTTPS websites without embedded credentials are allowed.");
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if (isPrivateHost(host)) throw new SecurityException("Private and local website addresses are blocked.");
        return uri;
    }

    private boolean isPrivateHost(String host) {
        if (host.equals("localhost") || host.endsWith(".localhost") || host.endsWith(".local") ||
                host.endsWith(".internal") || host.endsWith(".lan") || host.contains(":")) return true;
        Matcher matcher = Pattern.compile("^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})$").matcher(host);
        if (!matcher.matches()) return false;
        int a = Integer.parseInt(matcher.group(1));
        int b = Integer.parseInt(matcher.group(2));
        return a == 0 || a == 10 || a == 127 || (a == 169 && b == 254) ||
                (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168);
    }

    private String originOf(Uri uri) {
        if (uri == null || uri.getScheme() == null || uri.getHost() == null) return "";
        int port = uri.getPort();
        return uri.getScheme().toLowerCase(Locale.ROOT) + "://" +
                uri.getHost().toLowerCase(Locale.ROOT) + (port > 0 ? ":" + port : "");
    }

    private boolean isOriginAllowed(String origin) {
        if (origin == null || origin.isEmpty()) return false;
        Set<String> allowed = getSharedPreferences(PREFS, MODE_PRIVATE).getStringSet("allowed_origins", Collections.emptySet());
        return allowed.contains(origin);
    }

    private void requestOriginPermission(String url, Runnable allowed, Runnable denied) {
        final Uri uri;
        try { uri = validatePublicHttpsUrl(url); }
        catch (Exception error) { denied.run(); return; }
        String origin = originOf(uri);
        if (isOriginAllowed(origin)) {
            allowed.run();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Allow website access?")
                .setMessage("AI Space wants to open and read visible content from:\n\n" + origin +
                        "\n\nPage text may be sent to your selected AI model provider. Do not approve sensitive websites.")
                .setPositiveButton("Allow this website", (dialog, which) -> {
                    Set<String> current = getSharedPreferences(PREFS, MODE_PRIVATE).getStringSet("allowed_origins", Collections.emptySet());
                    java.util.HashSet<String> updated = new java.util.HashSet<>(current);
                    updated.add(origin);
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit().putStringSet("allowed_origins", updated).apply();
                    allowed.run();
                })
                .setNegativeButton("Cancel", (dialog, which) -> denied.run())
                .setOnCancelListener(dialog -> denied.run())
                .show();
    }

    private void clearBrowserPermissions() {
        new AlertDialog.Builder(this)
                .setTitle("Reset website permissions?")
                .setMessage("This removes all saved website permissions and closes the browser page in this app.")
                .setPositiveButton("Reset permissions", (dialog, which) -> {
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove("allowed_origins").apply();
                    browserView.stopLoading();
                    browserView.loadUrl("about:blank");
                    addressInput.setText("");
                    statusText.setText("All website permissions cleared.");
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showAiSpaceTab() {
        aiSpaceView.setVisibility(View.VISIBLE);
        browserView.setVisibility(View.GONE);
        aiTabButton.setAlpha(1f);
        browserTabButton.setAlpha(0.65f);
        statusText.setText(nativeBridgeAvailable ? "AI Space · Native browser companion ready" : "AI Space · Update Android System WebView for browser tools");
    }

    private void showBrowserTab() {
        aiSpaceView.setVisibility(View.GONE);
        browserView.setVisibility(View.VISIBLE);
        aiTabButton.setAlpha(0.65f);
        browserTabButton.setAlpha(1f);
        if (browserView.getUrl() == null) statusText.setText("Browser · no website open");
    }

    @Override
    public void onBackPressed() {
        if (browserView.getVisibility() == View.VISIBLE && browserView.canGoBack()) {
            browserView.goBack();
        } else if (browserView.getVisibility() == View.VISIBLE) {
            showAiSpaceTab();
        } else if (aiSpaceView.canGoBack()) {
            aiSpaceView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (aiSpaceView != null) aiSpaceView.destroy();
        if (browserView != null) browserView.destroy();
        super.onDestroy();
    }
}
