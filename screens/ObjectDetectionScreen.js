import React, { useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Dimensions,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  models,
  useObjectDetector,
} from 'react-native-executorch';

import { useImage } from '@shopify/react-native-skia';

const SCREEN_WIDTH = Dimensions.get('window').width;
const IMAGE_WIDTH = SCREEN_WIDTH - 40;

export default function ObjectDetectionScreen() {
  const detector = useObjectDetector(
    models.objectDetection.SSDLITE320_MOBILENET_V3_LARGE.DEFAULT
  );

  const [imageUri, setImageUri] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Decode image using Skia
  const skiaImage = useImage(imageUri);

  const imageWidth = skiaImage ? skiaImage.width() : 1;
  const imageHeight = skiaImage ? skiaImage.height() : 1;

  const displayHeight = IMAGE_WIDTH * (imageHeight / imageWidth);

  // Select image from gallery
  const selectImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 1,
      });

      if (!result.canceled && result.assets?.length > 0) {
        setImageUri(result.assets[0].uri);
        setResults([]);
        setErrorMessage('');
      }
    } catch (error) {
      setErrorMessage(error.message || 'Unable to select image');
    }
  };

  // Detect objects in selected image
  const detectImageObjects = async () => {
    if (
      !imageUri ||
      !skiaImage ||
      !detector.isReady ||
      !detector.detectObjects
    ) {
      setErrorMessage('Please wait until the image and AI model are ready.');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage('');
      setResults([]);

      // Convert image into raw pixel data
      const pixels = skiaImage.readPixels();

      if (!(pixels instanceof Uint8Array)) {
        throw new Error('Unable to read image pixels.');
      }

      // Create ExecuTorch ImageBuffer
      const imageBuffer = {
        data: pixels,
        width: imageWidth,
        height: imageHeight,
        format: 'rgba',
        layout: 'hwc',
      };

      // Run object detection
      const detections = await detector.detectObjects(imageBuffer, {
        confidenceThreshold: 0.5,
        iouThreshold: 0.55,
      });

      setResults(detections || []);

    } catch (error) {
      setErrorMessage(
        error.message || 'Object detection failed'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>

      <Text style={styles.title}>
        Object Detection
      </Text>

      <Text style={styles.subtitle}>
        Powered by React Native ExecuTorch AI
      </Text>

      {/* Model Status */}
      <View style={styles.modelBox}>

        {detector.isReady ? (
          <Text style={styles.ready}>
            AI Model Ready
          </Text>
        ) : (
          <>
            <ActivityIndicator size="large" color="#2563EB" />

            <Text style={styles.modelText}>
              Loading Object Detection Model...
            </Text>

            <Text style={styles.progress}>
              {Math.round(detector.downloadProgress || 0)}%
            </Text>
          </>
        )}

        {detector.error && (
          <Text style={styles.error}>
            {detector.error.message}
          </Text>
        )}

      </View>

      {/* Select Image */}
      <TouchableOpacity
        style={styles.pickButton}
        onPress={selectImage}
      >
        <Text style={styles.buttonText}>
          Select Image from Gallery
        </Text>
      </TouchableOpacity>

      {/* Selected Image and Bounding Boxes */}
      {imageUri && (
        <>
          {skiaImage ? (
            <View
              style={[
                styles.imageContainer,
                {
                  width: IMAGE_WIDTH,
                  height: displayHeight,
                },
              ]}
            >

              <Image
                source={{ uri: imageUri }}
                style={styles.image}
                resizeMode="stretch"
              />

              {/* Draw detected object boxes */}
              {results.map((item, index) => {
                const box = item.box;

                const left = (box.xmin / imageWidth) * IMAGE_WIDTH;
                const top = (box.ymin / imageHeight) * displayHeight;
                const width =
                  ((box.xmax - box.xmin) / imageWidth) * IMAGE_WIDTH;
                const height =
                  ((box.ymax - box.ymin) / imageHeight) * displayHeight;

                return (
                  <View
                    key={`${item.label}-${index}`}
                    style={[
                      styles.boundingBox,
                      {
                        left,
                        top,
                        width,
                        height,
                      },
                    ]}
                  >
                    <Text style={styles.boxLabel}>
                      {item.label} {(item.confidence * 100).toFixed(0)}%
                    </Text>
                  </View>
                );
              })}

            </View>
          ) : (
            <Text style={styles.modelText}>
              Preparing image...
            </Text>
          )}

          {/* Detect Button */}
          <TouchableOpacity
            style={[
              styles.detectButton,
              (!detector.isReady || !skiaImage || loading) &&
                styles.disabledButton,
            ]}
            onPress={detectImageObjects}
            disabled={!detector.isReady || !skiaImage || loading}
          >
            <Text style={styles.buttonText}>
              Detect Objects
            </Text>
          </TouchableOpacity>
        </>
      )}

      {/* Loading */}
      {loading && (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#2563EB" />

          <Text style={styles.modelText}>
            Detecting Objects...
          </Text>
        </View>
      )}

      {/* Error */}
      {errorMessage !== '' && (
        <Text style={styles.error}>
          {errorMessage}
        </Text>
      )}

      {/* Detection Results */}
      {results.length > 0 && (
        <View style={styles.resultBox}>

          <Text style={styles.resultTitle}>
            Detection Results ({results.length})
          </Text>

          {results.map((item, index) => (
            <View
              key={`${item.label}-${index}`}
              style={styles.resultItem}
            >

              <Text style={styles.label}>
                {index + 1}. {item.label}
              </Text>

              <Text style={styles.confidence}>
                Confidence: {(item.confidence * 100).toFixed(2)}%
              </Text>

            </View>
          ))}

        </View>
      )}

      {results.length === 0 && imageUri && !loading && (
        <Text style={styles.modelText}>
          {detector.isReady
            ? 'Press Detect Objects to analyze the image.'
            : 'Waiting for AI model...'}
        </Text>
      )}

    </ScrollView>
  );
}

const styles = StyleSheet.create({

  container: {
    flexGrow: 1,
    backgroundColor: '#F1F5F9',
    padding: 20,
    alignItems: 'center',
  },

  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#1E293B',
    marginTop: 25,
  },

  subtitle: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 8,
    marginBottom: 25,
  },

  modelBox: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 20,
  },

  ready: {
    color: '#16A34A',
    fontSize: 17,
    fontWeight: 'bold',
  },

  modelText: {
    color: '#475569',
    marginTop: 10,
    fontSize: 15,
    textAlign: 'center',
  },

  progress: {
    color: '#2563EB',
    marginTop: 5,
  },

  pickButton: {
    backgroundColor: '#2563EB',
    padding: 15,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
  },

  detectButton: {
    backgroundColor: '#16A34A',
    padding: 15,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginTop: 15,
  },

  disabledButton: {
    opacity: 0.5,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },

  imageContainer: {
    marginTop: 20,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },

  image: {
    width: '100%',
    height: '100%',
  },

  boundingBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#16A34A',
    backgroundColor: 'rgba(22,163,74,0.08)',
  },

  boxLabel: {
    position: 'absolute',
    top: -22,
    left: -2,
    backgroundColor: '#16A34A',
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
    paddingHorizontal: 4,
    paddingVertical: 2,
  },

  loadingBox: {
    padding: 20,
    alignItems: 'center',
  },

  resultBox: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 12,
    marginTop: 25,
    marginBottom: 30,
  },

  resultTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 20,
  },

  resultItem: {
    marginBottom: 15,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },

  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#334155',
  },

  confidence: {
    fontSize: 14,
    color: '#2563EB',
    marginTop: 5,
  },

  error: {
    color: '#DC2626',
    marginTop: 15,
    textAlign: 'center',
  },

});