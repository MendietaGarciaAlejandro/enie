package es.enie;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/** La ventana de una app de Android hecha con Ñ: enseña la página que lleva dentro, sin salir a la red. */
public class Principal extends Activity {
    /** Google reserva este nombre para las páginas que van dentro de una app: no existe en la red. */
    private static final String CASA = "appassets.androidplatform.net";
    private static final int ELEGIR = 1;

    private WebView web;
    private ValueCallback<Uri[]> alElegir;

    @Override
    protected void onCreate(Bundle guardado) {
        super.onCreate(guardado);
        web = new WebView(this);
        WebSettings a = web.getSettings();
        a.setJavaScriptEnabled(true);
        a.setDomStorageEnabled(true);
        a.setMediaPlaybackRequiresUserGesture(false);
        a.setAllowFileAccess(false);
        a.setAllowContentAccess(false);
        // El tamaño de letra del sistema descolocaría un editor, donde cada letra tiene su sitio.
        a.setTextZoom(100);
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new Cromo());
        web.addJavascriptInterface(new Guardador(), "EnieAndroid");

        FrameLayout marco = new FrameLayout(this);
        marco.setBackgroundColor(Color.BLACK);
        marco.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        marco.setOnApplyWindowInsetsListener(new Margenes());
        setContentView(marco);
        web.loadUrl("https://" + CASA + "/index.html");
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onActivityResult(int que, int resultado, Intent datos) {
        if (que != ELEGIR || alElegir == null) return;
        Uri[] r = null;
        if (resultado == RESULT_OK && datos != null) {
            if (datos.getClipData() != null) {
                r = new Uri[datos.getClipData().getItemCount()];
                for (int i = 0; i < r.length; i++) r[i] = datos.getClipData().getItemAt(i).getUri();
            } else if (datos.getData() != null) r = new Uri[] {datos.getData()};
        }
        alElegir.onReceiveValue(r);
        alElegir = null;
    }

    /** Deja libres las barras del sistema y el teclado: al salir, la página se queda con menos alto. */
    private static class Margenes implements View.OnApplyWindowInsetsListener {
        @Override
        @SuppressWarnings("deprecation")
        public WindowInsets onApplyWindowInsets(View v, WindowInsets m) {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = m.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(m.getSystemWindowInsetLeft(), m.getSystemWindowInsetTop(), m.getSystemWindowInsetRight(), m.getSystemWindowInsetBottom());
            return m.consumeSystemWindowInsets();
        }
    }

    private class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest p) {
            Uri u = p.getUrl();
            if (!CASA.equals(u.getHost())) return null;
            String ruta = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            try {
                return new WebResourceResponse(tipo(ruta), "utf-8", getAssets().open("sitio" + ruta));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "No existe", new HashMap<>(), vacio());
            }
        }

        /** Los enlaces a otros sitios se abren en el navegador. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest p) {
            if (CASA.equals(p.getUrl().getHost())) return false;
            String e = String.valueOf(p.getUrl().getScheme());
            if (e.equals("https") || e.equals("http") || e.equals("mailto") || e.equals("tel")) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, p.getUrl()));
                } catch (ActivityNotFoundException x) {
                    decir("No hay ninguna app para abrir ese enlace");
                }
            }
            return true;
        }
    }

    private class Cromo extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> respuesta, FileChooserParams p) {
            if (alElegir != null) alElegir.onReceiveValue(null);
            alElegir = respuesta;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            // Android no conoce todas las extensiones, como .sf2: si hay alguna, se deja elegir cualquier archivo.
            ArrayList<String> tipos = new ArrayList<>();
            boolean todos = false;
            for (String t : p.getAcceptTypes()) {
                if (t.contains("/")) tipos.add(t);
                else if (!t.isEmpty()) todos = true;
            }
            if (!todos && !tipos.isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, tipos.toArray(new String[0]));
            try {
                startActivityForResult(i, ELEGIR);
            } catch (ActivityNotFoundException e) {
                alElegir = null;
                return false;
            }
            return true;
        }

        /** Los teclados MIDI. A lo demás, que no se usa, se dice que no. */
        @Override
        public void onPermissionRequest(PermissionRequest p) {
            boolean midi = CASA.equals(p.getOrigin().getHost());
            for (String r : p.getResources()) midi &= r.equals(PermissionRequest.RESOURCE_MIDI_SYSEX);
            if (midi) p.grant(p.getResources());
            else p.deny();
        }
    }

    /** Lo que se descarga en la página, que aquí no tiene un navegador que lo guarde. Llega a trozos, porque una grabación ocupa mucho. */
    private class Guardador {
        private final Map<Integer, OutputStream> abiertos = new HashMap<>();
        private final Map<Integer, Uri> lugares = new HashMap<>();
        private int ultimo = 0;

        @JavascriptInterface
        public synchronized int abrir(String nombre, String tipo) {
            String n = nombre.replaceAll("[\\\\/:*?\"<>|]", "_");
            try {
                OutputStream s;
                Uri u = null;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, n);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, tipo.isEmpty() ? "application/octet-stream" : tipo);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) throw new IOException();
                    s = getContentResolver().openOutputStream(u);
                } else s = new FileOutputStream(new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), n));
                abiertos.put(++ultimo, s);
                lugares.put(ultimo, u);
                return ultimo;
            } catch (IOException | RuntimeException e) {
                decir("No se ha podido guardar " + n);
                return 0;
            }
        }

        @JavascriptInterface
        public synchronized boolean escribir(int cual, String base64) {
            try {
                abiertos.get(cual).write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException | RuntimeException e) {
                return false;
            }
        }

        @JavascriptInterface
        public synchronized void cerrar(int cual, boolean bien) {
            OutputStream s = abiertos.remove(cual);
            Uri u = lugares.remove(cual);
            if (s == null) return;
            try {
                s.close();
            } catch (IOException e) {
                bien = false;
            }
            if (u != null) {
                if (bien) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContentResolver().update(u, v, null, null);
                } else getContentResolver().delete(u, null, null);
            }
            decir(!bien ? "No se ha podido guardar" : u != null ? "Guardado en Descargas" : "Guardado en la carpeta de la app");
        }
    }

    private void decir(String que) {
        runOnUiThread(() -> Toast.makeText(this, que, Toast.LENGTH_LONG).show());
    }

    private static InputStream vacio() {
        return new ByteArrayInputStream(new byte[0]);
    }

    private static String tipo(String ruta) {
        String e = ruta.substring(ruta.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
        switch (e) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "wav": return "audio/wav";
            case "woff2": return "font/woff2";
            case "wasm": return "application/wasm";
            default:
                String t = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(e);
                return t == null ? "application/octet-stream" : t;
        }
    }
}
