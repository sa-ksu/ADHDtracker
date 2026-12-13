package com.tracker2000.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "NativeStep",
    permissions = {
        @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION })
    }
)
public class NativeStepPlugin extends Plugin implements SensorEventListener {
    private SensorManager sensorManager;
    private Sensor stepSensor;
    private String sensorType = "none";
    private boolean isListening = false;
    private long lastSteps = 0;

    @Override
    public void load() {
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            stepSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
            if (stepSensor != null) {
                sensorType = "TYPE_STEP_COUNTER";
            } else {
                stepSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
                if (stepSensor != null) {
                    sensorType = "TYPE_STEP_DETECTOR";
                }
            }
        }
    }

    private boolean hasActivityPermission() {
        if (Build.VERSION.SDK_INT < 29) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.ACTIVITY_RECOGNITION
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean startListeningInternal() {
        if (sensorManager == null || stepSensor == null || !hasActivityPermission()) {
            return false;
        }
        if (!isListening) {
            isListening = sensorManager.registerListener(this, stepSensor, SensorManager.SENSOR_DELAY_UI);
        }
        return isListening;
    }

    private JSObject buildStatus(boolean started) {
        JSObject ret = new JSObject();
        ret.put("hasSensor", stepSensor != null);
        ret.put("sensorType", sensorType);
        ret.put("permissionGranted", hasActivityPermission());
        ret.put("listening", isListening);
        ret.put("started", started);
        ret.put("steps", lastSteps);
        return ret;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatus(isListening));
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!hasActivityPermission()) {
            requestPermissionForAlias("activity", call, "activityPermCallback");
            return;
        }
        boolean ok = startListeningInternal();
        call.resolve(buildStatus(ok));
    }

    @PermissionCallback
    private void activityPermCallback(PluginCall call) {
        boolean granted = getPermissionState("activity") == PermissionState.GRANTED || hasActivityPermission();
        boolean ok = granted && startListeningInternal();
        call.resolve(buildStatus(ok));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (sensorManager != null && isListening) {
            sensorManager.unregisterListener(this);
            isListening = false;
        }
        call.resolve(buildStatus(false));
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.values == null || event.values.length == 0) {
            return;
        }
        if (event.sensor.getType() == Sensor.TYPE_STEP_COUNTER) {
            lastSteps = Math.round(event.values[0]);
        } else if (event.sensor.getType() == Sensor.TYPE_STEP_DETECTOR) {
            lastSteps += Math.max(1, Math.round(event.values[0]));
        }
        JSObject ret = new JSObject();
        ret.put("steps", lastSteps);
        ret.put("sensorType", sensorType);
        notifyListeners("stepUpdate", ret);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Not needed
    }

    @Override
    protected void handleOnDestroy() {
        if (sensorManager != null && isListening) {
            sensorManager.unregisterListener(this);
            isListening = false;
        }
        super.handleOnDestroy();
    }
}
