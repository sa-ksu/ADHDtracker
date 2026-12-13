package com.tracker2000.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeStepPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
