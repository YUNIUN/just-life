package top.yuniun.justlife;

import android.webkit.CookieManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // WebView 的 Cookie 默认只存在内存里，进程被杀后会丢失登录态。
    // 退到后台/停止时强制落盘，保证 jl_access / jl_refresh 能跨进程重启保留。
    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }
}
