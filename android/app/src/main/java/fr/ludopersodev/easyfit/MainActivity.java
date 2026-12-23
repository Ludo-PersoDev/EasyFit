package fr.ludopersodev.easyfit;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(TrainingSessionPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                goBack();
            }
        });
    }

    /** Le bouton retour ne doit ni perdre une séance en cours, ni revenir à l'écran de connexion. */
    private void goBack() {
        WebView webView = getBridge() == null ? null : getBridge().getWebView();
        if (webView == null || TrainingService.isRunning() || isHome(webView.getUrl()) || !webView.canGoBack()) {
            moveTaskToBack(true);
        } else {
            webView.goBack();
        }
    }

    private static boolean isHome(String url) {
        return url != null && "/dashboard".equals(Uri.parse(url).getPath());
    }
}
