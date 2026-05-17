package uz.agroai.flowerrover;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

public class MainActivity extends Activity {
    private static final String PREFS_NAME = "flower_rover_settings";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String DEFAULT_SERVER_URL = "http://192.168.0.133:8765";

    private FrameLayout root;
    private WebView webView;
    private LinearLayout connectView;
    private EditText serverInput;
    private TextView statusText;
    private ProgressBar progressBar;
    private SharedPreferences preferences;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            window.setStatusBarColor(Color.parseColor("#07100B"));
            window.setNavigationBarColor(Color.parseColor("#07100B"));
        }

        preferences = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        buildViews();
        showConnectView(null);
    }

    private void buildViews() {
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#07100B"));

        webView = new WebView(this);
        webView.setVisibility(View.GONE);
        setupWebView(webView);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        connectView = buildConnectView();
        root.addView(connectView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
    }

    private LinearLayout buildConnectView() {
        LinearLayout screen = new LinearLayout(this);
        screen.setOrientation(LinearLayout.VERTICAL);
        screen.setGravity(Gravity.CENTER);
        screen.setPadding(dp(28), dp(20), dp(28), dp(20));
        screen.setBackgroundColor(Color.parseColor("#07100B"));

        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER_HORIZONTAL);
        panel.setPadding(dp(24), dp(20), dp(24), dp(20));
        panel.setMinimumWidth(dp(420));
        panel.setBackground(rounded("#101B14", 8, "#2FE6A8", 1));

        TextView title = new TextView(this);
        title.setText("Flower Rover");
        title.setTextColor(Color.WHITE);
        title.setTextSize(26);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        panel.addView(title, matchWrap());

        TextView subtitle = new TextView(this);
        subtitle.setText("Server manzili");
        subtitle.setTextColor(Color.parseColor("#AAB8AF"));
        subtitle.setTextSize(14);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subtitleParams = matchWrap();
        subtitleParams.setMargins(0, dp(4), 0, dp(14));
        panel.addView(subtitle, subtitleParams);

        serverInput = new EditText(this);
        serverInput.setSingleLine(true);
        serverInput.setText(preferences.getString(KEY_SERVER_URL, DEFAULT_SERVER_URL));
        serverInput.setSelectAllOnFocus(true);
        serverInput.setHint("192.168.0.133:8765");
        serverInput.setTextColor(Color.WHITE);
        serverInput.setHintTextColor(Color.parseColor("#77887D"));
        serverInput.setTextSize(20);
        serverInput.setGravity(Gravity.CENTER);
        serverInput.setInputType(android.text.InputType.TYPE_TEXT_VARIATION_URI);
        serverInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        serverInput.setBackground(rounded("#07100B", 8, "#314438", 1));
        serverInput.setPadding(dp(14), 0, dp(14), 0);
        LinearLayout.LayoutParams inputParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(52)
        );
        panel.addView(serverInput, inputParams);

        Button connectButton = new Button(this);
        connectButton.setText("Ulanish");
        connectButton.setTextColor(Color.parseColor("#07100B"));
        connectButton.setTextSize(17);
        connectButton.setTypeface(Typeface.DEFAULT_BOLD);
        connectButton.setAllCaps(false);
        connectButton.setBackground(rounded("#D8FF76", 8, "#D8FF76", 0));
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(50)
        );
        buttonParams.setMargins(0, dp(12), 0, 0);
        panel.addView(connectButton, buttonParams);

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setVisibility(View.INVISIBLE);
        LinearLayout.LayoutParams progressParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(4)
        );
        progressParams.setMargins(0, dp(14), 0, 0);
        panel.addView(progressBar, progressParams);

        statusText = new TextView(this);
        statusText.setTextColor(Color.parseColor("#AAB8AF"));
        statusText.setTextSize(13);
        statusText.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams statusParams = matchWrap();
        statusParams.setMargins(0, dp(12), 0, 0);
        panel.addView(statusText, statusParams);

        View.OnClickListener connectListener = new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                connectToServer();
            }
        };
        connectButton.setOnClickListener(connectListener);
        serverInput.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override
            public boolean onEditorAction(TextView textView, int actionId, KeyEvent event) {
                boolean enterPressed = event != null
                        && event.getKeyCode() == KeyEvent.KEYCODE_ENTER
                        && event.getAction() == KeyEvent.ACTION_UP;
                if (actionId == EditorInfo.IME_ACTION_GO || enterPressed) {
                    connectToServer();
                    return true;
                }
                return false;
            }
        });

        screen.addView(panel, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));
        return screen;
    }

    private void setupWebView(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            CookieManager.getInstance().setAcceptThirdPartyCookies(view, true);
        }
        CookieManager.getInstance().setAcceptCookie(true);

        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView webView, int newProgress) {
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress >= 100 ? View.INVISIBLE : View.VISIBLE);
            }
        });
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                progressBar.setVisibility(View.INVISIBLE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && request.isForMainFrame()) {
                    showConnectView("Serverga ulanib bo'lmadi. IP/port va Wi-Fi ni tekshiring.");
                }
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                    showConnectView("Serverga ulanib bo'lmadi. IP/port va Wi-Fi ni tekshiring.");
                }
            }
        });
    }

    private void connectToServer() {
        String normalizedUrl;
        try {
            normalizedUrl = normalizeServerUrl(serverInput.getText().toString());
        } catch (IllegalArgumentException error) {
            showConnectView(error.getMessage());
            return;
        }

        hideKeyboard();
        preferences.edit().putString(KEY_SERVER_URL, normalizedUrl).apply();
        serverInput.setText(normalizedUrl);
        statusText.setText("Ulanmoqda: " + normalizedUrl);
        progressBar.setProgress(0);
        progressBar.setVisibility(View.VISIBLE);
        connectView.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
        webView.loadUrl(normalizedUrl);
    }

    private String normalizeServerUrl(String rawValue) {
        String value = rawValue == null ? "" : rawValue.trim();
        if (value.length() == 0) {
            throw new IllegalArgumentException("Server manzilini kiriting.");
        }

        if (!value.startsWith("http://") && !value.startsWith("https://")) {
            if (!value.contains(":") && !value.contains("/")) {
                value = value + ":8765";
            }
            value = "http://" + value;
        }

        while (value.endsWith("/") && value.length() > "http://".length()) {
            value = value.substring(0, value.length() - 1);
        }

        Uri uri = Uri.parse(value);
        String host = uri.getHost();
        if (host == null || host.length() == 0) {
            throw new IllegalArgumentException("Manzil formati: 192.168.0.133:8765");
        }
        return value;
    }

    private void showConnectView(String message) {
        if (webView != null) {
            webView.setVisibility(View.GONE);
        }
        if (connectView != null) {
            connectView.setVisibility(View.VISIBLE);
        }
        if (progressBar != null) {
            progressBar.setVisibility(View.INVISIBLE);
        }
        if (statusText != null) {
            statusText.setText(message == null
                    ? "Oxirgi manzil saqlanadi. Orqaga tugmasi server ekranini ochadi."
                    : message);
        }
        if (serverInput != null) {
            serverInput.requestFocus();
        }
    }

    private void hideKeyboard() {
        InputMethodManager manager = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (manager != null && serverInput != null) {
            manager.hideSoftInputFromWindow(serverInput.getWindowToken(), 0);
        }
    }

    private GradientDrawable rounded(String color, int radiusDp, String strokeColor, int strokeWidthDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(Color.parseColor(color));
        drawable.setCornerRadius(dp(radiusDp));
        if (strokeWidthDp > 0) {
            drawable.setStroke(dp(strokeWidthDp), Color.parseColor(strokeColor));
        }
        return drawable;
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
    }

    private int dp(int value) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round(value * density);
    }

    @Override
    public void onBackPressed() {
        if (connectView != null && connectView.getVisibility() != View.VISIBLE) {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
            } else {
                showConnectView(null);
            }
            return;
        }
        super.onBackPressed();
    }
}
