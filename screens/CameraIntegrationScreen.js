
import React, {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';

import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useFrameOutput,
} from 'react-native-vision-camera';

import {
  models,
  useObjectDetector,
} from 'react-native-executorch';

import {
  useResizer,
} from 'react-native-vision-camera-resizer';

import {
  scheduleOnRN,
} from 'react-native-worklets';

// Model input dimensions from the official example.
const INPUT_SIZE = {
  width: 384,
  height: 384,
};

export default function CameraIntegrationScreen() {
  // Camera permission.
  const {
    hasPermission,
    requestPermission,
  } = useCameraPermission();

  // Use the rear camera.
  const device = useCameraDevice('back');

  // ExecuTorch object detection model.
  const detector = useObjectDetector(
    models.objectDetection.YOLO26.NANO.SIZE_384.DEFAULT
  );

  const {
    detectObjectsWorklet,
  } = detector;

  // GPU resizer.
  const {
    resizer,
  } = useResizer({
    ...INPUT_SIZE,
    channelOrder: 'rgb',
    dataType: 'uint8',
    scaleMode: 'cover',
    pixelLayout: 'interleaved',
  });

  const [detections, setDetections] = useState([]);
  const [cameraActive, setCameraActive] = useState(true);
  const [inferenceCount, setInferenceCount] = useState(0);
  const [lastDetectionTime, setLastDetectionTime] = useState(null);

  // Request camera permission.
  useEffect(() => {
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  // This callback executes on the React Native thread.
  const updateDetections = useCallback((results) => {
    setDetections(results);
    setInferenceCount((previous) => previous + 1);
    setLastDetectionTime(Date.now());
  }, []);

  // Camera frame processing pipeline.
  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    dropFramesWhileBusy: true,

    onFrame(frame) {
      'worklet';

      if (!resizer || !detectObjectsWorklet) {
        frame.dispose();
        return;
      }

      let resized;

      try {
        // 1. Resize frame and convert YUV to RGB on GPU.
        resized = resizer.resize(frame);

        // 2. Get pixel data from the resized GPU frame.
        const data = new Uint8Array(
          resized.getPixelBuffer()
        );

        // 3. Create ExecuTorch ImageBuffer.
        const input = {
          data,
          ...INPUT_SIZE,
          format: 'rgb',
          layout: 'hwc',
        };

        // 4. Run synchronous object detection.
        const results = detectObjectsWorklet(input);

        // 5. Send detections to the React Native thread.
        scheduleOnRN(updateDetections, results);

      } catch (error) {
        // Ignore errors if a frame closes during processing.
      } finally {
        // 6. Release native frame and GPU resources.
        resized?.dispose();
        frame.dispose();
      }
    },
  });

  const clearDetections = () => {
    setDetections([]);
    setInferenceCount(0);
    setLastDetectionTime(null);
  };

  const toggleCamera = () => {
    setCameraActive((previous) => !previous);

    if (cameraActive) {
      clearDetections();
    }
  };

  // Permission status.
  if (!hasPermission) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>
          Camera Permission Required
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={requestPermission}
        >
          <Text style={styles.buttonText}>
            Grant Camera Permission
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Camera device status.
  if (!device) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>
          No Back Camera Available
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Live camera preview */}
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={cameraActive}
        orientationSource="interface"
        outputs={[frameOutput]}
        resizeMode="cover"
      />

      {/* Top information */}
      <View style={styles.topPanel}>
        <Text style={styles.heading}>
          Real-Time Object Detection
        </Text>

        <Text style={styles.status}>
          {detector.isReady
            ? 'AI model ready'
            : `Downloading model: ${Math.round(
                detector.downloadProgress || 0
              )}%`}
        </Text>

        {!detector.isReady && (
          <View style={styles.progressBackground}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${detector.downloadProgress || 0}%`,
                },
              ]}
            />
          </View>
        )}

        {detector.error && (
          <Text style={styles.error}>
            {String(
              detector.error.message || detector.error
            )}
          </Text>
        )}
      </View>

      {/* Detection results */}
      <View style={styles.bottomPanel}>
        <View style={styles.panelHeader}>
          <Text style={styles.panelTitle}>
            Detected Objects ({detections.length})
          </Text>

          <TouchableOpacity onPress={clearDetections}>
            <Text style={styles.clearText}>
              Clear
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.resultsList}
          nestedScrollEnabled
        >
          {detections.length === 0 ? (
            <Text style={styles.emptyText}>
              Point the camera at objects to detect them.
            </Text>
          ) : (
            detections.map((item, index) => (
              <View
                key={`${item.label}-${index}`}
                style={styles.detectionItem}
              >
                <View style={styles.detectionNumber}>
                  <Text style={styles.numberText}>
                    {index + 1}
                  </Text>
                </View>

                <View style={styles.detectionInfo}>
                  <Text style={styles.objectName}>
                    {item.label}
                  </Text>

                  <Text style={styles.confidence}>
                    Confidence: {(item.confidence * 100).toFixed(1)}%
                  </Text>

                  {item.box && (
                    <Text style={styles.coordinates}>
                      Box: {Math.round(item.box.xmin)},{' '}
                      {Math.round(item.box.ymin)} -{' '}
                      {Math.round(item.box.xmax)},{' '}
                      {Math.round(item.box.ymax)}
                    </Text>
                  )}
                </View>
              </View>
            ))
          )}
        </ScrollView>

        <Text style={styles.inferenceInfo}>
          Frames processed: {inferenceCount}
        </Text>

        <TouchableOpacity
          style={[
            styles.button,
            !detector.isReady && styles.disabledButton,
          ]}
          onPress={toggleCamera}
          disabled={!detector.isReady}
        >
          <Text style={styles.buttonText}>
            {cameraActive ? 'Pause Camera' : 'Resume Camera'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },

  center: {
    flex: 1,
    backgroundColor: '#101114',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },

  topPanel: {
    position: 'absolute',
    top: 45,
    left: 15,
    right: 15,
    backgroundColor: 'rgba(0,0,0,0.75)',
    padding: 14,
    borderRadius: 12,
  },

  heading: {
    color: '#ffffff',
    fontSize: 19,
    fontWeight: 'bold',
  },

  title: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },

  status: {
    color: '#70e0a1',
    fontSize: 13,
    marginTop: 8,
  },

  progressBackground: {
    height: 6,
    backgroundColor: '#555555',
    borderRadius: 5,
    marginTop: 10,
    overflow: 'hidden',
  },

  progressFill: {
    height: 6,
    backgroundColor: '#36c77b',
  },

  bottomPanel: {
    position: 'absolute',
    bottom: 20,
    left: 15,
    right: 15,
    maxHeight: '48%',
    backgroundColor: 'rgba(0,0,0,0.85)',
    padding: 14,
    borderRadius: 12,
  },

  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },

  panelTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: 'bold',
  },

  clearText: {
    color: '#ff7777',
    fontSize: 14,
  },

  resultsList: {
    maxHeight: 190,
  },

  emptyText: {
    color: '#cccccc',
    fontSize: 14,
    paddingVertical: 12,
  },

  detectionItem: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.10)',
    padding: 10,
    borderRadius: 9,
    marginBottom: 8,
    alignItems: 'center',
  },

  detectionNumber: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#2878e8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  numberText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },

  detectionInfo: {
    flex: 1,
  },

  objectName: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },

  confidence: {
    color: '#70e0a1',
    fontSize: 13,
    marginTop: 3,
  },

  coordinates: {
    color: '#cccccc',
    fontSize: 11,
    marginTop: 3,
  },

  inferenceInfo: {
    color: '#bbbbbb',
    fontSize: 12,
    marginVertical: 10,
  },

  button: {
    backgroundColor: '#2878e8',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 8,
  },

  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },

  disabledButton: {
    opacity: 0.5,
  },

  error: {
    color: '#ff7777',
    marginTop: 8,
  },
});
