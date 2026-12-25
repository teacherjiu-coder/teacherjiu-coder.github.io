package com.teacherjiu.comhwal;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** 웹 화면 테마(라이트·다크)에 맞춰 상태 바·내비게이션 바 영역의 배경과 아이콘 색을 바꾼다. */
@CapacitorPlugin(name = "AppTheme")
public class AppThemePlugin extends Plugin {

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void apply(PluginCall call) {
        final boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        final int color;
        try {
            color = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException e) {
            call.reject("Invalid color");
            return;
        }

        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            // Android 15+ 는 바 색을 직접 못 바꾸고, 바 뒤로 창 배경이 비침
            window.setBackgroundDrawable(new ColorDrawable(color));
            bridge.getWebView().setBackgroundColor(color);
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            bars.setAppearanceLightStatusBars(!dark);
            window.setStatusBarColor(color);
            // 내비게이션 바의 어두운 아이콘은 Android 8.0 부터 지원
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                bars.setAppearanceLightNavigationBars(!dark);
                window.setNavigationBarColor(color);
            }
            call.resolve();
        });
    }
}
