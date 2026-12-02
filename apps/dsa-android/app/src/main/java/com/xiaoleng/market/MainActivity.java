package com.xiaoleng.market;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.view.animation.DecelerateInterpolator;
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
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.ProgressBar;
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
import org.json.JSONArray;
import org.json.JSONException;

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

    private static final int LAUNCH_BG = 0xff111418;
    private static final int LAUNCH_ACCENT = 0xffdcba6f;
    private ObjectAnimator brandMotion;

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private LinearLayout startupPanel() {
        LinearLayout layout = column();
        layout.setBackgroundColor(LAUNCH_BG);
        layout.setGravity(Gravity.CENTER);
        return layout;
    }

    private TextView launchText(String text, int size, int color) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER);
        return view;
    }

    private TextView addBrand(LinearLayout panel, String stage) {
        stopBrandMotion();
        ImageView brand = new ImageView(this);
        brand.setImageResource(R.drawable.brand);
        brand.setScaleType(ImageView.ScaleType.CENTER_CROP);
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setColor(LAUNCH_BG);
        shape.setCornerRadius(dp(24));
        brand.setBackground(shape);
        brand.setClipToOutline(true);
        panel.addView(brand, new LinearLayout.LayoutParams(dp(92), dp(92)));
        TextView title = launchText("小冷行情", 24, 0xffeeeae0);
        title.setPadding(0, dp(18), 0, dp(8));
        panel.addView(title);
        TextView status = launchText(stage, 14, LAUNCH_ACCENT);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        panel.addView(status);
        if (ValueAnimator.areAnimatorsEnabled()) {
            brandMotion = ObjectAnimator.ofFloat(brand, View.ALPHA, 0.55f, 1f);
            brandMotion.setDuration(180);
            brandMotion.setInterpolator(new DecelerateInterpolator());
            brandMotion.start();
        }
        return status;
    }

    private void stopBrandMotion() {
        if (brandMotion != null) {
            brandMotion.cancel();
            brandMotion = null;
        }
    }

    private void showLauncher(boolean autoStart) {
        finishUpload(null);
        if (page != null) {
            page.destroy();
            page = null;
        }
        LinearLayout layout = startupPanel();
        TextView status = addBrand(layout, "正在准备工作台…");
        ProgressBar progress = new ProgressBar(this);
        progress.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(LAUNCH_ACCENT));
        LinearLayout.LayoutParams progressParams = new LinearLayout.LayoutParams(dp(25), dp(25));
        progressParams.topMargin = dp(16);
        layout.addView(progress, progressParams);
        Button local = new Button(this);
        local.setText("重试启动");
        layout.addView(local);
        Button demo = new Button(this);
        demo.setText("打开模拟行情试用");
        demo.setVisibility(autoStart ? View.GONE : View.VISIBLE);
        demo.setOnClickListener(v -> open(Uri.parse(DEMO_ORIGIN + "/"), true));
        layout.addView(demo);
        local.setOnClickListener(v -> startLocal(local, status, demo, progress));
        setContentView(layout);
        applySystemBarTheme(LAUNCH_BG, false);
        layout.requestApplyInsets();
        if (autoStart) startLocal(local, status, demo, progress);
        else {
            stopBrandMotion();
            progress.setVisibility(View.GONE);
            status.setText("可以重试启动，或先查看模拟行情。");
        }
    }

    private void startLocal(Button button, TextView status, Button demo, ProgressBar progress) {
        button.setVisibility(View.GONE);
        demo.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        status.setText("正在启动手机本地服务…");
        new Thread(() -> {
            try {
                synchronized (STARTUP_LOCK) {
                    if (localUrl == null) startBackend(status);
                }
                runOnUiThread(() -> {
                    if (!isDestroyed()) open(Uri.parse(localUrl), false);
                });
            } catch (Exception failure) {
                android.util.Log.e("LocalTerminal", "Embedded runtime startup failed", failure);
                runOnUiThread(() -> {
                    if (isDestroyed()) return;
                    stopBrandMotion();
                    button.setVisibility(View.VISIBLE);
                    progress.setVisibility(View.GONE);
                    status.setText("本地服务启动失败，请重试。");
                    demo.setVisibility(View.VISIBLE);
                });
            }
        }, "dsa-startup").start();
    }

    private void startupStatus(TextView status, String message) {
        runOnUiThread(() -> { if (!isDestroyed()) status.setText(message); });
    }

    private void startBackend(TextView status) throws Exception {
        long start = android.os.SystemClock.elapsedRealtime();
        File root = new File(getFilesDir(), "terminal");
        File frontend = new File(getCacheDir(), "frontend-" +
            getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime);
        if (!new File(frontend, ".ready").exists()) {
            startupStatus(status, "首次启动，正在展开应用资源…");
            for (String asset : getAssets().list("")) {
                if (!asset.equals("chaquopy") && !asset.equals("demo")) copyAsset(asset, new File(frontend, asset));
            }
            new File(frontend, ".ready").createNewFile();
        }

        long assetsReady = android.os.SystemClock.elapsedRealtime();
        startupStatus(status, "正在启动手机本地分析引擎…");
        if (!Python.isStarted()) Python.start(new AndroidPlatform(getApplicationContext()));
        long runtimeReady = android.os.SystemClock.elapsedRealtime();
        android.content.SharedPreferences preferences = getSharedPreferences("local_server", MODE_PRIVATE);
        String secret = UUID.randomUUID().toString();
        int port = Python.getInstance().getModule("android_runtime")
            .callAttr("start", root.getAbsolutePath(), frontend.getAbsolutePath(),
                secret, preferences.getInt("port", 0)).toInt();
        String origin = "http://127.0.0.1:" + port;
        awaitBackend(origin, secret);
        android.util.Log.i("LocalTerminal", "Startup ms: assets=" + (assetsReady - start)
            + ", python=" + (runtimeReady - assetsReady)
            + ", api=" + (android.os.SystemClock.elapsedRealtime() - runtimeReady));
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

    private void applySystemBarTheme(int background, boolean light) {
        Window window = getWindow();
        window.setBackgroundDrawable(new ColorDrawable(background));
        window.setStatusBarColor(background);
        window.setNavigationBarColor(background);
        WindowInsetsController controller = window.getDecorView().getWindowInsetsController();
        int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        if (controller != null) controller.setSystemBarsAppearance(light ? mask : 0, mask);
    }

    private void syncSystemBarTheme(WebView view) {
        if (page != view || localUrl == null || isDestroyed()) return;
        String url = view.getUrl();
        if (url == null || !url.startsWith(localUrl)) return;

        view.evaluateJavascript(
            "(() => { const root = getComputedStyle(document.documentElement);"
                + "const rgb = getComputedStyle(document.body).backgroundColor.match(/^rgb[(]([0-9]+), *([0-9]+), *([0-9]+)[)]$/);"
                + "return rgb && [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), root.colorScheme === 'light']; })()",
            result -> {
                if (page != view || isDestroyed() || "null".equals(result)) return;
                try {
                    JSONArray values = new JSONArray(result);
                    int background = Color.rgb(values.getInt(0), values.getInt(1), values.getInt(2));
                    applySystemBarTheme(background, values.getBoolean(3));
                } catch (JSONException ignored) {
                    // A stylesheet may still be loading.
                }
            });
    }

    private void syncSystemBarThemeAfterSelection(WebView view) {
        String url = view.getUrl();
        if (localUrl != null && url != null && url.startsWith(localUrl + "appearance")) {
            view.postDelayed(() -> syncSystemBarTheme(view), 120);
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && page != null) syncSystemBarTheme(page);
    }

    private void open(Uri address, boolean demo) {
        LinearLayout layout = column();
        if (demo) {
            Button back = new Button(this);
            back.setText("返回启动");
            back.setOnClickListener(v -> showLauncher(false));
            layout.addView(back);
        } else {
            layout.setPadding(0, 0, 0, 0);
            layout.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets system = insets.getInsets(android.view.WindowInsets.Type.systemBars());
                int keyboard = insets.getInsets(android.view.WindowInsets.Type.ime()).bottom;
                view.setPadding(system.left, system.top, system.right, Math.max(system.bottom, keyboard));
                return insets;
            });
        }
        stopBrandMotion();
        FrameLayout container = new FrameLayout(this);
        LinearLayout waiting = demo ? null : new LinearLayout(this);
        if (waiting != null) {
            waiting.setOrientation(LinearLayout.VERTICAL);
            waiting.setGravity(Gravity.CENTER);
            waiting.setBackgroundColor(LAUNCH_BG);
            waiting.setPadding(dp(16), dp(16), dp(16), dp(16));
        }
        TextView stage = waiting == null ? null : addBrand(waiting, "正在打开工作台…");
        Button retry = waiting == null ? null : new Button(this);
        if (retry != null) {
            retry.setText("返回启动");
            retry.setVisibility(View.GONE);
            retry.setOnClickListener(v -> showLauncher(false));
            waiting.addView(retry);
        }
        Runnable loadFailed = () -> {
            if (stage == null || isDestroyed()) return;
            stopBrandMotion();
            waiting.setVisibility(View.VISIBLE);
            retry.setVisibility(View.VISIBLE);
            stage.setText("工作台载入失败，请返回重试。");
        };
        page = new WebView(this);
        if (!demo) {
            page.setBackgroundColor(LAUNCH_BG);
            page.setOnTouchListener((view, event) -> {
                if (event.getActionMasked() == MotionEvent.ACTION_UP) syncSystemBarThemeAfterSelection((WebView) view);
                return false;
            });
            page.setOnKeyListener((view, keyCode, event) -> {
                if (event.getAction() == KeyEvent.ACTION_UP) syncSystemBarThemeAfterSelection((WebView) view);
                return false;
            });
        }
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

            @Override public void onPageCommitVisible(WebView view, String url) {
                if (waiting != null && retry.getVisibility() != View.VISIBLE && page == view) {
                    waiting.setVisibility(View.GONE);
                    stopBrandMotion();
                }
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (!demo) syncSystemBarTheme(view);
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError failure) {
                if (request.isForMainFrame() && page == view) loadFailed.run();
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse failure) {
                if (request.isForMainFrame() && page == view) loadFailed.run();
            }
        });
        container.addView(page, new FrameLayout.LayoutParams(-1, -1));
        if (waiting != null) container.addView(waiting, new FrameLayout.LayoutParams(-1, -1));
        layout.addView(container, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(layout);
        layout.requestApplyInsets();
        if (demo) {
            page.loadUrl(address.toString());
        } else {
            CookieManager.getInstance().setCookie(address.toString(),
                "dsa_mobile=" + localSecret + "; Path=/; HttpOnly; SameSite=Strict",
                success -> {
                    if (page == null || isDestroyed()) return;
                    if (Boolean.TRUE.equals(success)) page.loadUrl(address.toString());
                    else loadFailed.run();
                });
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
        stopBrandMotion();
        finishUpload(null);
        if (page != null) page.destroy();
        super.onDestroy();
    }
}
