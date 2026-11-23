package com.xiaoleng.market;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import android.webkit.CookieManager;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import android.webkit.ValueCallback;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.IOException;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.UUID;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String DEMO_ORIGIN = "https://appassets.androidplatform.net";
    private WebView page;
    private ValueCallback<Uri[]> upload;
    private static final int PICK_FILE = 91;
    private static final Object STARTUP_LOCK = new Object();
    private static String localUrl;
    private static String localSecret;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        showLauncher(true);
    }

    private void showLauncher(boolean autoStart) {
        finishUpload(null);
        if (page != null) {
            page.destroy();
            page = null;
        }
        LinearLayout layout = column();
        TextView title = new TextView(this);
        title.setText("小冷交易终端");
        title.setTextSize(28);
        layout.addView(title);
        TextView status = new TextView(this);
        Button local = new Button(this);
        local.setText("启动交易终端");
        layout.addView(local);
        layout.addView(status);
        Button demo = new Button(this);
        demo.setText("打开模拟行情试用");
        demo.setVisibility(autoStart ? View.GONE : View.VISIBLE);
        demo.setOnClickListener(v -> open(Uri.parse(DEMO_ORIGIN + "/"), true));
        layout.addView(demo);
        local.setOnClickListener(v -> startLocal(local, status, demo));
        setContentView(layout);
        if (autoStart) startLocal(local, status, demo);
    }

    private void startLocal(Button button, TextView status, Button demo) {
        button.setEnabled(false);
        status.setText("正在启动手机本地服务…");
        new Thread(() -> {
            try {
                synchronized (STARTUP_LOCK) {
                    if (localUrl == null) startBackend();
                }
                runOnUiThread(() -> {
                    if (!isDestroyed()) open(Uri.parse(localUrl), false);
                });
            } catch (Exception failure) {
                android.util.Log.e("LocalTerminal", "Embedded runtime startup failed", failure);
                runOnUiThread(() -> {
                    button.setEnabled(true);
                    status.setText("本地服务启动失败，请重试。");
                    demo.setVisibility(View.VISIBLE);
                });
            }
        }, "dsa-startup").start();
    }

    private void startBackend() throws Exception {
        File root = new File(getFilesDir(), "terminal");
        File frontend = new File(getCacheDir(), "frontend-" +
            getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime);
        if (!new File(frontend, ".ready").exists()) {
            for (String asset : getAssets().list("")) {
                if (!asset.equals("chaquopy") && !asset.equals("demo")) copyAsset(asset, new File(frontend, asset));
            }
            new File(frontend, ".ready").createNewFile();
        }

        if (!Python.isStarted()) Python.start(new AndroidPlatform(getApplicationContext()));
        android.content.SharedPreferences preferences = getSharedPreferences("local_server", MODE_PRIVATE);
        String secret = UUID.randomUUID().toString();
        int port = Python.getInstance().getModule("android_runtime")
            .callAttr("start", root.getAbsolutePath(), frontend.getAbsolutePath(),
                secret, preferences.getInt("port", 0)).toInt();
        String origin = "http://127.0.0.1:" + port;
        awaitBackend(origin, secret);
        preferences.edit().putInt("port", port).apply();
        localSecret = secret;
        localUrl = origin + "/";
    }

    private void awaitBackend(String origin, String token) throws Exception {
        for (int attempt = 0; attempt < 100; attempt++) {
            HttpURLConnection request = (HttpURLConnection) new URL(origin + "/api/health").openConnection();
            try {
                request.setConnectTimeout(500);
                request.setReadTimeout(500);
                request.setRequestProperty("Cookie", "dsa_mobile=" + token);
                if (request.getResponseCode() == 200) return;
            } catch (IOException ignored) {
                // Uvicorn's lifespan is still starting.
            } finally {
                request.disconnect();
            }
            Thread.sleep(200);
        }
        throw new IOException("Local API did not respond");
    }

    private void copyAsset(String name, File target) throws IOException {
        String[] children = getAssets().list(name);
        if (children != null && children.length > 0) {
            target.mkdirs();
            for (String child : children) copyAsset(name + "/" + child, new File(target, child));
        } else {
            target.getParentFile().mkdirs();
            try (InputStream stream = getAssets().open(name); FileOutputStream output = new FileOutputStream(target)) {
                byte[] buffer = new byte[16384];
                int read;
                while ((read = stream.read(buffer)) != -1) output.write(buffer, 0, read);
            }
        }
    }

    private LinearLayout column() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(16 * getResources().getDisplayMetrics().density);
        layout.setPadding(pad, pad, pad, pad);
        layout.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets system = insets.getInsets(android.view.WindowInsets.Type.systemBars());
            int keyboard = insets.getInsets(android.view.WindowInsets.Type.ime()).bottom;
            view.setPadding(pad + system.left, pad + system.top, pad + system.right, pad + Math.max(system.bottom, keyboard));
            return insets;
        });
        return layout;
    }

    private boolean sameOrigin(Uri a, Uri b) {
        return b.getScheme().equals(a.getScheme()) && b.getHost().equalsIgnoreCase(a.getHost())
            && (a.getPort() == -1 ? 443 : a.getPort()) == (b.getPort() == -1 ? 443 : b.getPort());
    }

    private void open(Uri address, boolean demo) {
        LinearLayout layout = column();
        if (demo) {
            Button back = new Button(this);
            back.setText("返回启动");
            back.setOnClickListener(v -> showLauncher(false));
            layout.addView(back);
        } else {
            layout.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets system = insets.getInsets(android.view.WindowInsets.Type.systemBars());
                int keyboard = insets.getInsets(android.view.WindowInsets.Type.ime()).bottom;
                view.setPadding(system.left, system.top, system.right, Math.max(system.bottom, keyboard));
                return insets;
            });
        }
        TextView error = new TextView(this);
        error.setVisibility(View.GONE);
        layout.addView(error);
        page = new WebView(this);
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                finishUpload(null);
                upload = callback;
                if (!demo && params.getMode() == FileChooserParams.MODE_OPEN) {
                    try {
                        startActivityForResult(params.createIntent(), PICK_FILE);
                        return true;
                    } catch (android.content.ActivityNotFoundException ignored) { }
                }
                finishUpload(null);
                return true;
            }
        });
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (sameOrigin(url, address)) return false;
                if (request.isForMainFrame() && "https".equals(url.getScheme()) && !demo) {
                    Intent browser = new Intent(Intent.ACTION_VIEW, url);
                    try { startActivity(browser); } catch (android.content.ActivityNotFoundException ignored) { }
                }
                return true;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!demo) return null;
                Uri url = request.getUrl();
                if (!sameOrigin(url, address)) return unavailable(403, "Forbidden");
                String path = url.getPath();
                if (path == null) return unavailable(404, "Not Found");
                if (!"GET".equals(request.getMethod()) || !path.matches("/[A-Za-z0-9_%./^=-]*") || path.contains("..")) {
                    return unavailable(403, "Forbidden");
                }
                String asset = path.substring(1);
                if (asset.startsWith("api/")) {
                    if (asset.equals("api/v1/stocks/macro-overview")) {
                        asset = "demo/macro.json";
                    } else if (asset.equals("api/v1/auth/status")) {
                        asset = "demo/auth.json";
                    } else if (asset.matches("api/v1/stocks/(SPY|AAPL|600519)/(history|quote)")) {
                        String[] parts = asset.split("/");
                        asset = "demo/" + parts[3] + "-" + parts[4] + ".json";
                    } else {
                        return unavailable(503, "Backend connection required");
                    }
                } else if (request.isForMainFrame()) {
                    asset = "index.html";
                }
                try {
                    String mime = asset.endsWith(".js") ? "text/javascript" : asset.endsWith(".css") ? "text/css"
                        : asset.endsWith(".json") ? "application/json" : asset.endsWith(".png") ? "image/png"
                        : asset.endsWith(".svg") ? "image/svg+xml" : "text/html";
                    return new WebResourceResponse(mime, "UTF-8", getAssets().open(asset));
                } catch (IOException exception) {
                    return unavailable(404, "Not Found");
                }
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError failure) {
                if (request.isForMainFrame()) {
                    error.setText("工作台载入失败，请重新启动应用。");
                    error.setVisibility(View.VISIBLE);
                }
            }
        });
        layout.addView(page, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(layout);
        if (demo) {
            page.loadUrl(address.toString());
        } else {
            CookieManager.getInstance().setCookie(address.toString(),
                "dsa_mobile=" + localSecret + "; Path=/; HttpOnly; SameSite=Strict",
                success -> { if (Boolean.TRUE.equals(success) && page != null) page.loadUrl(address.toString()); });
        }
    }

    private WebResourceResponse unavailable(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason, Map.of(), null);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_FILE) return;
        Uri selected = resultCode == RESULT_OK && data != null ? data.getData() : null;
        finishUpload(selected != null && "content".equals(selected.getScheme()) ? new Uri[]{selected} : null);
    }

    private void finishUpload(Uri[] files) {
        if (upload == null) return;
        ValueCallback<Uri[]> callback = upload;
        upload = null;
        callback.onReceiveValue(files);
    }

    @Override public void onBackPressed() {
        if (page != null && page.canGoBack()) page.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        finishUpload(null);
        if (page != null) page.destroy();
        super.onDestroy();
    }
}
