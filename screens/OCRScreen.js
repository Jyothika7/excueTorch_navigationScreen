
import React, { useState } from 'react';

import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Alert,
  useWindowDimensions,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import { useImage } from '@shopify/react-native-skia';

import Svg, { Polygon } from 'react-native-svg';

import {
  models,
  useOpticalCharacterRecognizer,
} from 'react-native-executorch';

// Convert the selected image into an ExecuTorch ImageBuffer.
function ImageToBuffer({ uri, onReady, onError }) {
  const skImage = useImage(uri);

  React.useEffect(() => {
    if (!skImage) return;

    try {
      const width = skImage.width();
      const height = skImage.height();

      const pixels = skImage.readPixels(0, 0, {
        width,
        height,
        colorType: 4, // RGBA_8888
        alphaType: 2, // Unpremultiplied alpha
      });

      if (!pixels || pixels.length !== width * height * 4) {
        throw new Error('Could not read valid RGBA pixel data.');
      }

      const imageBuffer = {
        data: new Uint8Array(pixels),
        width,
        height,
        format: 'rgba',
        layout: 'hwc',
      };

      onReady(imageBuffer);
    } catch (error) {
      onError(error);
    }
  }, [skImage, uri, onReady, onError]);

  return null;
}

export default function OCRScreen() {
  const { width: screenWidth } = useWindowDimensions();

  const ocr = useOpticalCharacterRecognizer(
    models.ocr.PADDLE.PPOCRV6_SMALL.DEFAULT
  );

  const [imageUri, setImageUri] = useState(null);
  const [imageBuffer, setImageBuffer] = useState(null);
  const [detections, setDetections] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [imageSize, setImageSize] = useState(null);
  const [elapsedTime, setElapsedTime] = useState(null);

  const displayWidth = screenWidth - 32;

  const displayHeight = imageSize
    ? displayWidth * (imageSize.height / imageSize.width)
    : 0;

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 1,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];

      setImageUri(asset.uri);
      setImageSize({
        width: asset.width,
        height: asset.height,
      });

      setImageBuffer(null);
      setDetections([]);
      setElapsedTime(null);
    } catch (error) {
      console.error('Image picker error:', error);
      Alert.alert('Image picker error', String(error));
    }
  };

  const handleBufferReady = React.useCallback((buffer) => {
    setImageBuffer(buffer);
  }, []);

  const handleBufferError = React.useCallback((error) => {
    console.error('Image conversion error:', error);
    Alert.alert('Image conversion failed', error.message);
  }, []);

  const recognizeText = async () => {
    if (!ocr.isReady) {
      Alert.alert('Please wait', 'OCR model is still loading.');
      return;
    }

    if (!imageBuffer) {
      Alert.alert('Please wait', 'Image is still being prepared.');
      return;
    }

    try {
      setProcessing(true);
      setDetections([]);

      const start = Date.now();

      const result = await ocr.recognizeCharacters(imageBuffer, {
        confidenceThreshold: 0.5,
      });

      const end = Date.now();

      console.log('OCR results:', result);

      setDetections(result);
      setElapsedTime(end - start);

    } catch (error) {
      console.error('OCR recognition error:', error);
      Alert.alert('OCR Error', String(error));
    } finally {
      setProcessing(false);
    }
  };

  const extractedText = detections
    .map((item) => item.text)
    .join('\n');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>Text Recognition (OCR)</Text>

      <Text style={styles.subtitle}>
        Extract text from images using on-device AI.
      </Text>

      {/* Model status */}
      <View style={styles.modelCard}>
        {ocr.isReady ? (
          <Text style={styles.readyText}>
            ✓ OCR Model Ready
          </Text>
        ) : (
          <>
            <ActivityIndicator color="#2563eb" />

            <Text style={styles.modelText}>
              Downloading OCR model...
            </Text>

            <Text style={styles.progressText}>
              {Math.round(ocr.downloadProgress ?? 0)}%
            </Text>
          </>
        )}

        {ocr.error && (
          <Text style={styles.errorText}>
            {String(ocr.error)}
          </Text>
        )}
      </View>

      {/* Image picker */}
      <TouchableOpacity
        style={styles.pickButton}
        onPress={pickImage}
      >
        <Text style={styles.buttonText}>
          Select Image
        </Text>
      </TouchableOpacity>

      {/* Image preview and text boxes */}
      {imageUri && (
        <View style={styles.previewContainer}>
          <Text style={styles.sectionTitle}>
            Selected Image
          </Text>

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

            <Svg
              width={displayWidth}
              height={displayHeight}
              viewBox={`0 0 ${imageSize.width} ${imageSize.height}`}
              style={StyleSheet.absoluteFill}
            >
              {detections.map((item, index) => {
                if (!item.quad || item.quad.length !== 4) {
                  return null;
                }

                const points = item.quad
                  .map((point) => `${point.x},${point.y}`)
                  .join(' ');

                return (
                  <Polygon
                    key={index}
                    points={points}
                    fill="rgba(37,99,235,0.12)"
                    stroke="#2563eb"
                    strokeWidth={Math.max(
                      2,
                      imageSize.width / 300
                    )}
                  />
                );
              })}
            </Svg>
          </View>
        </View>
      )}

      {/* OCR button */}
      {imageUri && (
        <TouchableOpacity
          style={[
            styles.recognizeButton,
            (!ocr.isReady || !imageBuffer || processing) &&
              styles.disabledButton,
          ]}
          onPress={recognizeText}
          disabled={!ocr.isReady || !imageBuffer || processing}
        >
          {processing ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>
              Recognize Text
            </Text>
          )}
        </TouchableOpacity>
      )}

      {imageUri && !imageBuffer && (
        <Text style={styles.modelText}>
          Preparing image for OCR...
        </Text>
      )}

      {/* Results */}
      {detections.length > 0 && (
        <View style={styles.resultsContainer}>
          <Text style={styles.sectionTitle}>
            Recognition Results
          </Text>

          <View style={styles.statsCard}>
            <Text style={styles.statText}>
              Text lines detected: {detections.length}
            </Text>

            <Text style={styles.statText}>
              Processing time: {elapsedTime} ms
            </Text>
          </View>

          {detections.map((item, index) => (
            <View key={index} style={styles.resultCard}>
              <Text style={styles.resultNumber}>
                Line {index + 1}
              </Text>

              <Text style={styles.resultText}>
                {item.text}
              </Text>

              <Text style={styles.confidenceText}>
                Confidence: {(item.confidence * 100).toFixed(1)}%
              </Text>
            </View>
          ))}

          <Text style={styles.sectionTitle}>
            Complete Extracted Text
          </Text>

          <View style={styles.fullTextCard}>
            <Text selectable style={styles.fullText}>
              {extractedText}
            </Text>
          </View>
        </View>
      )}

      {imageUri && detections.length === 0 && !processing && (
        <Text style={styles.modelText}>
          Select Recognize Text to start OCR.
        </Text>
      )}

      {/* Hidden conversion component */}
      {imageUri && (
        <ImageToBuffer
          uri={imageUri}
          onReady={handleBufferReady}
          onError={handleBufferError}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },

  content: {
    padding: 16,
    paddingBottom: 40,
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#111827',
    textAlign: 'center',
    marginTop: 20,
  },

  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },

  modelCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 18,
    gap: 8,
  },

  readyText: {
    color: '#15803d',
    fontWeight: 'bold',
    fontSize: 16,
  },

  modelText: {
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 10,
  },

  progressText: {
    color: '#2563eb',
    fontWeight: 'bold',
  },

  errorText: {
    color: '#dc2626',
    textAlign: 'center',
  },

  pickButton: {
    backgroundColor: '#2563eb',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },

  recognizeButton: {
    backgroundColor: '#15803d',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 18,
  },

  disabledButton: {
    opacity: 0.45,
  },

  buttonText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 16,
  },

  previewContainer: {
    marginTop: 24,
    alignItems: 'center',
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 22,
    marginBottom: 12,
    alignSelf: 'flex-start',
  },

  statsCard: {
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 10,
    width: '100%',
    marginBottom: 12,
  },

  statText: {
    color: '#374151',
    fontSize: 14,
    marginVertical: 3,
  },

  resultsContainer: {
    marginTop: 10,
  },

  resultCard: {
    backgroundColor: '#ffffff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },

  resultNumber: {
    color: '#2563eb',
    fontWeight: 'bold',
    marginBottom: 8,
  },

  resultText: {
    fontSize: 17,
    color: '#111827',
  },

  confidenceText: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 8,
  },

  fullTextCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 10,
  },

  fullText: {
    color: '#111827',
    fontSize: 16,
    lineHeight: 25,
  },
});
