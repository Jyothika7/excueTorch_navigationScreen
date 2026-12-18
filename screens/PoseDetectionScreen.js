
import React, { useState } from 'react';

import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  models,
  useKeypointDetector,
} from 'react-native-executorch';

import {
  useImage,
  ColorType,
  AlphaType,
} from '@shopify/react-native-skia';

import Svg, {
  Line,
  Circle,
  Rect,
} from 'react-native-svg';

// COCO skeleton connections
const SKELETON = [
  ['leftShoulder', 'rightShoulder'],

  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftWrist'],

  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightWrist'],

  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],

  ['leftHip', 'leftKnee'],
  ['leftKnee', 'leftAnkle'],

  ['rightHip', 'rightKnee'],
  ['rightKnee', 'rightAnkle'],

  ['nose', 'leftEye'],
  ['nose', 'rightEye'],
  ['leftEye', 'leftEar'],
  ['rightEye', 'rightEar'],
];

// All 17 COCO body landmarks
const LANDMARK_NAMES = [
  'nose',
  'leftEye',
  'rightEye',
  'leftEar',
  'rightEar',
  'leftShoulder',
  'rightShoulder',
  'leftElbow',
  'rightElbow',
  'leftWrist',
  'rightWrist',
  'leftHip',
  'rightHip',
  'leftKnee',
  'rightKnee',
  'leftAnkle',
  'rightAnkle',
];

export default function PoseDetectionScreen() {
  const { width: screenWidth } = useWindowDimensions();

  // YOLO26 human pose model
  const detector = useKeypointDetector(
    models.keypointDetection.YOLO26_POSE.DEFAULT
  );

  const [imageUri, setImageUri] = useState(null);
  const [poses, setPoses] = useState([]);
  const [isDetecting, setIsDetecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Decode selected image using Skia
  const skImage = useImage(imageUri);

  // Select and crop image
  const selectImage = async () => {
    try {
      setErrorMessage('');
      setPoses([]);

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 1,
        });

      if (!result.canceled && result.assets?.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Image picker error:', error);
      setErrorMessage(error.message || 'Image selection failed.');
    }
  };

  // Convert image into ExecuTorch ImageBuffer
  const createImageBuffer = () => {
    if (!skImage) {
      throw new Error('Image is still loading.');
    }

    const width = skImage.width();
    const height = skImage.height();

    if (!width || !height) {
      throw new Error('Invalid image dimensions.');
    }

    const pixels = skImage.readPixels(0, 0, {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });

    if (!pixels) {
      throw new Error('Unable to read image pixels.');
    }

    const expectedSize = width * height * 4;

    if (pixels.length !== expectedSize) {
      throw new Error(
        `Pixel data size mismatch. Expected ${expectedSize}, got ${pixels.length}.`
      );
    }

    return {
      data: new Uint8Array(pixels),
      width,
      height,
      format: 'rgba',
      layout: 'hwc',
    };
  };

  // Run pose estimation
  const detectPose = async () => {
    if (!detector.isReady || !detector.detectKeypoints) {
      setErrorMessage('Pose detection model is not ready.');
      return;
    }

    if (!skImage) {
      setErrorMessage('Please wait for the image to load.');
      return;
    }

    try {
      setIsDetecting(true);
      setErrorMessage('');
      setPoses([]);

      const imageBuffer = createImageBuffer();

      console.log(
        'Image dimensions:',
        imageBuffer.width,
        imageBuffer.height
      );

      const results = await detector.detectKeypoints(
        imageBuffer,
        {
          confidenceThreshold: 0.25,
          iouThreshold: 0.7,
        }
      );

      console.log('Detected people:', results.length);
      console.log('Pose results:', JSON.stringify(results, null, 2));

      setPoses(results);

      if (results.length === 0) {
        setErrorMessage(
          'No human pose detected. Try a clear image showing the person.'
        );
      }
    } catch (error) {
      console.error('Pose detection error:', error);
      setErrorMessage(error.message || 'Pose detection failed.');
    } finally {
      setIsDetecting(false);
    }
  };

  // Calculate image display dimensions
  const imageWidth = skImage ? skImage.width() : 0;
  const imageHeight = skImage ? skImage.height() : 0;

  const availableWidth = Math.min(screenWidth - 32, 420);
  const availableHeight = 520;

  const scale = imageWidth && imageHeight
    ? Math.min(
        availableWidth / imageWidth,
        availableHeight / imageHeight
      )
    : 0;

  const displayWidth = imageWidth * scale;
  const displayHeight = imageHeight * scale;

  // Convert original image coordinates to displayed coordinates
  const getPoint = (landmark) => {
    if (
      !landmark ||
      landmark.confidence < 0.3 ||
      !Number.isFinite(landmark.x) ||
      !Number.isFinite(landmark.y)
    ) {
      return null;
    }

    return {
      x: landmark.x * scale,
      y: landmark.y * scale,
    };
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>
        Pose & Keypoint Detection
      </Text>

      <Text style={styles.subtitle}>
        Detect human body joints and visualize the skeleton.
      </Text>

      {/* Model status */}
      <View style={styles.statusBox}>
        {detector.isReady ? (
          <Text style={styles.readyText}>
            Pose model ready
          </Text>
        ) : detector.error ? (
          <Text style={styles.errorText}>
            Model error: {detector.error.message}
          </Text>
        ) : (
          <View style={styles.loadingRow}>
            <ActivityIndicator color="#2563EB" />
            <Text style={styles.statusText}>
              Loading model: {Math.round(
                detector.downloadProgress || 0
              )}%
            </Text>
          </View>
        )}
      </View>

      {/* Select image */}
      <TouchableOpacity
        style={styles.selectButton}
        onPress={selectImage}
      >
        <Text style={styles.buttonText}>
          Select and Crop Image
        </Text>
      </TouchableOpacity>

      {/* Image preview */}
      {imageUri && (
        <View style={styles.previewSection}>
          <Text style={styles.sectionTitle}>
            Pose Preview
          </Text>

          {!skImage ? (
            <ActivityIndicator
              size="large"
              color="#2563EB"
              style={styles.imageLoading}
            />
          ) : (
            <View
              style={{
                width: displayWidth,
                height: displayHeight,
                position: 'relative',
              }}
            >
              <Image
                source={{ uri: imageUri }}
                style={{
                  width: displayWidth,
                  height: displayHeight,
                }}
                resizeMode="stretch"
              />

              {/* Draw pose skeletons */}
              <Svg
                width={displayWidth}
                height={displayHeight}
                viewBox={`0 0 ${displayWidth} ${displayHeight}`}
                style={StyleSheet.absoluteFill}
              >
                {poses.map((pose, personIndex) => {
                  const landmarks = pose.landmarks || {};

                  const box = pose.box;

                  return (
                    <React.Fragment key={`person-${personIndex}`}>
                      {/* Person bounding box */}
                      {box && (
                        <Rect
                          x={box.xmin * scale}
                          y={box.ymin * scale}
                          width={(box.xmax - box.xmin) * scale}
                          height={(box.ymax - box.ymin) * scale}
                          stroke="#FACC15"
                          strokeWidth="2"
                          fill="none"
                        />
                      )}

                      {/* Skeleton connections */}
                      {SKELETON.map(([from, to], index) => {
                        const start = getPoint(landmarks[from]);
                        const end = getPoint(landmarks[to]);

                        if (!start || !end) return null;

                        return (
                          <Line
                            key={`line-${personIndex}-${index}`}
                            x1={start.x}
                            y1={start.y}
                            x2={end.x}
                            y2={end.y}
                            stroke="#22C55E"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                        );
                      })}

                      {/* Landmark points */}
                      {LANDMARK_NAMES.map((name) => {
                        const point = getPoint(landmarks[name]);

                        if (!point) return null;

                        return (
                          <Circle
                            key={`point-${personIndex}-${name}`}
                            cx={point.x}
                            cy={point.y}
                            r="4"
                            fill="#EF4444"
                            stroke="#FFFFFF"
                            strokeWidth="1"
                          />
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </Svg>
            </View>
          )}
        </View>
      )}

      {/* Detection button */}
      {imageUri && (
        <TouchableOpacity
          style={[
            styles.detectButton,
            (!detector.isReady || !skImage || isDetecting) &&
              styles.disabledButton,
          ]}
          onPress={detectPose}
          disabled={!detector.isReady || !skImage || isDetecting}
        >
          {isDetecting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              Detect Pose
            </Text>
          )}
        </TouchableOpacity>
      )}

      {/* Error */}
      {errorMessage ? (
        <Text style={styles.errorMessage}>
          {errorMessage}
        </Text>
      ) : null}

      {/* Results */}
      {poses.length > 0 && (
        <View style={styles.resultsContainer}>
          <Text style={styles.sectionTitle}>
            Detected People ({poses.length})
          </Text>

          {poses.map((pose, index) => {
            const visibleLandmarks = LANDMARK_NAMES.filter(
              (name) =>
                pose.landmarks?.[name]?.confidence >= 0.3
            );

            return (
              <View
                key={`result-${index}`}
                style={styles.resultCard}
              >
                <Text style={styles.personTitle}>
                  Person {index + 1}
                </Text>

                <Text style={styles.confidence}>
                  Detection confidence: {' '}
                  {(pose.confidence * 100).toFixed(2)}%
                </Text>

                <Text style={styles.landmarkTitle}>
                  Visible body landmarks ({visibleLandmarks.length}/17)
                </Text>

                {visibleLandmarks.map((name) => (
                  <Text
                    key={name}
                    style={styles.landmarkText}
                  >
                    {name}: {' '}
                    {(pose.landmarks[name].confidence * 100).toFixed(1)}%
                  </Text>
                ))}
              </View>
            );
          })}
        </View>
      )}

      <Text style={styles.footer}>
        Powered by React Native ExecuTorch
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },

  content: {
    alignItems: 'center',
    padding: 16,
    paddingBottom: 40,
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#172554',
    marginTop: 25,
    textAlign: 'center',
  },

  subtitle: {
    color: '#64748B',
    fontSize: 14,
    marginTop: 8,
    marginBottom: 20,
    textAlign: 'center',
  },

  statusBox: {
    width: '100%',
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    marginBottom: 18,
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  statusText: {
    color: '#475569',
  },

  readyText: {
    color: '#15803D',
    fontWeight: 'bold',
  },

  errorText: {
    color: '#DC2626',
  },

  selectButton: {
    width: '100%',
    backgroundColor: '#2563EB',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },

  detectButton: {
    width: '100%',
    backgroundColor: '#15803D',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 18,
  },

  disabledButton: {
    opacity: 0.5,
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },

  previewSection: {
    width: '100%',
    alignItems: 'center',
    marginTop: 25,
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#172554',
    marginBottom: 14,
  },

  imageLoading: {
    margin: 35,
  },

  resultsContainer: {
    width: '100%',
    marginTop: 28,
  },

  resultCard: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 10,
    marginBottom: 12,
  },

  personTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#1D4ED8',
  },

  confidence: {
    color: '#475569',
    fontSize: 13,
    marginTop: 5,
  },

  landmarkTitle: {
    color: '#172554',
    fontWeight: 'bold',
    marginTop: 14,
    marginBottom: 7,
  },

  landmarkText: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
    textTransform: 'capitalize',
  },

  errorMessage: {
    color: '#DC2626',
    textAlign: 'center',
    marginTop: 16,
  },

  footer: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 30,
  },
});
