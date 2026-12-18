
import React, { useState, useCallback, useEffect } from 'react';

import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  useWindowDimensions,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  Skia,
  useImage,
  ColorType,
  AlphaType,
  ImageFormat,
} from '@shopify/react-native-skia';

import {
  models,
  useSemanticSegmenter,
} from 'react-native-executorch';

// Converts the selected image to an ExecuTorch ImageBuffer.
function ImageBufferLoader({ uri, onReady, onError }) {
  const image = useImage(uri);

  useEffect(() => {
    if (!image) return;

    try {
      const width = image.width();
      const height = image.height();

      const pixels = image.readPixels(0, 0, {
        width,
        height,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Unpremul,
      });

      if (!pixels || pixels.length !== width * height * 4) {
        throw new Error('Unable to read image pixels.');
      }

      onReady({
        data: new Uint8Array(pixels),
        width,
        height,
        format: 'rgba',
        layout: 'hwc',
      });
    } catch (error) {
      onError(error);
    }
  }, [image, onReady, onError]);

  return null;
}

// Converts the returned segmentation mask into a PNG image.
function createMaskDataUri(buffer) {
  const { width, height, data } = buffer;

  if (!data || data.length !== width * height * 4) {
    throw new Error(
      `Unexpected mask data size. Received ${data?.length ?? 0} bytes.`
    );
  }

  const skData = Skia.Data.fromBytes(new Uint8Array(data));

  const skImage = Skia.Image.MakeImage(
    {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    },
    skData,
    width * 4
  );

  if (!skImage) {
    throw new Error('Could not create an image from the segmentation mask.');
  }

  const base64 = skImage.encodeToBase64(ImageFormat.PNG, 100);

  if (!base64) {
    throw new Error('Could not encode the segmentation mask.');
  }

  return `data:image/png;base64,${base64}`;
}

export default function SemanticSegmentationScreen() {
  const { width: screenWidth } = useWindowDimensions();

  const segmenter = useSemanticSegmenter(
    models.semanticSegmentation.DEEPLAB_V3_RESNET50.DEFAULT
  );

  const [imageUri, setImageUri] = useState(null);
  const [imageBuffer, setImageBuffer] = useState(null);
  const [maskUri, setMaskUri] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [maskVisible, setMaskVisible] = useState(true);
  const [elapsedTime, setElapsedTime] = useState(null);
  const [imageSize, setImageSize] = useState(null);

  const displayWidth = screenWidth - 32;

  const displayHeight = imageSize
    ? displayWidth * (imageSize.height / imageSize.width)
    : 0;

  const handleBufferReady = useCallback((buffer) => {
    setImageBuffer(buffer);
  }, []);

  const handleBufferError = useCallback((error) => {
    console.error('Image conversion error:', error);
    Alert.alert('Image conversion error', String(error));
  }, []);

  // Select an image.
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
      setMaskUri(null);
      setElapsedTime(null);
      setMaskVisible(true);
    } catch (error) {
      console.error('Image picker error:', error);
      Alert.alert('Image picker error', String(error));
    }
  };

  // Run semantic segmentation.
  const runSegmentation = async () => {
    if (!segmenter.isReady) {
      Alert.alert('Please wait', 'Segmentation model is loading.');
      return;
    }

    if (!imageBuffer) {
      Alert.alert('Please wait', 'Image is being prepared.');
      return;
    }

    try {
      setProcessing(true);
      setMaskUri(null);

      const start = Date.now();

      const result = await segmenter.segment(imageBuffer);

      const end = Date.now();

      console.log('Segmentation result:', result);
      console.log('Mask dimensions:', {
        width: result.buffer.width,
        height: result.buffer.height,
      });
      console.log('Available color map:', result.colormap);

      const uri = createMaskDataUri(result.buffer);

      setMaskUri(uri);
      setElapsedTime(end - start);

    } catch (error) {
      console.error('Segmentation error:', error);
      Alert.alert('Segmentation error', String(error));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>
        Semantic Segmentation
      </Text>

      <Text style={styles.subtitle}>
        Classify individual pixels into different object categories.
      </Text>

      {/* Model status */}
      <View style={styles.modelCard}>
        {segmenter.isReady ? (
          <Text style={styles.readyText}>
            ✓ Segmentation Model Ready
          </Text>
        ) : (
          <>
            <ActivityIndicator color="#2563eb" />

            <Text style={styles.statusText}>
              Downloading segmentation model...
            </Text>

            <Text style={styles.progressText}>
              {Math.round(segmenter.downloadProgress ?? 0)}%
            </Text>
          </>
        )}

        {segmenter.error && (
          <Text style={styles.errorText}>
            {String(segmenter.error)}
          </Text>
        )}
      </View>

      {/* Pick image */}
      <TouchableOpacity
        style={styles.pickButton}
        onPress={pickImage}
      >
        <Text style={styles.buttonText}>
          Select Image
        </Text>
      </TouchableOpacity>

      {/* Image preparation */}
      {imageUri && (
        <ImageBufferLoader
          uri={imageUri}
          onReady={handleBufferReady}
          onError={handleBufferError}
        />
      )}

      {imageUri && !imageBuffer && (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#2563eb" />
          <Text style={styles.statusText}>
            Preparing image...
          </Text>
        </View>
      )}

      {/* Original image */}
      {imageUri && (
        <View style={styles.previewSection}>
          <Text style={styles.sectionTitle}>
            Original Image
          </Text>

          <Image
            source={{ uri: imageUri }}
            style={{
              width: displayWidth,
              height: displayHeight,
              borderRadius: 10,
            }}
            resizeMode="stretch"
          />
        </View>
      )}

      {/* Run segmentation */}
      {imageUri && (
        <TouchableOpacity
          style={[
            styles.segmentButton,
            (!segmenter.isReady || !imageBuffer || processing) &&
              styles.disabledButton,
          ]}
          onPress={runSegmentation}
          disabled={
            !segmenter.isReady || !imageBuffer || processing
          }
        >
          {processing ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>
              Run Segmentation
            </Text>
          )}
        </TouchableOpacity>
      )}

      {/* Segmentation result */}
      {maskUri && (
        <View style={styles.previewSection}>
          <Text style={styles.sectionTitle}>
            Segmentation Result
          </Text>

          <View
            style={{
              width: displayWidth,
              height: displayHeight,
              position: 'relative',
              overflow: 'hidden',
              borderRadius: 10,
              backgroundColor: '#d1d5db',
            }}
          >
            <Image
              source={{ uri: imageUri }}
              style={StyleSheet.absoluteFill}
              resizeMode="stretch"
            />

            {maskVisible && (
              <Image
                source={{ uri: maskUri }}
                style={[
                  StyleSheet.absoluteFill,
                  { opacity: 0.75 },
                ]}
                resizeMode="stretch"
              />
            )}
          </View>

          <TouchableOpacity
            style={styles.toggleButton}
            onPress={() => setMaskVisible((previous) => !previous)}
          >
            <Text style={styles.toggleText}>
              {maskVisible
                ? 'Hide Segmentation Mask'
                : 'Show Segmentation Mask'}
            </Text>
          </TouchableOpacity>

          <View style={styles.statsCard}>
            <Text style={styles.statText}>
              Processing time: {elapsedTime} ms
            </Text>

            <Text style={styles.statText}>
              Mask dimensions: {imageBuffer.width} × {imageBuffer.height}
            </Text>
          </View>
        </View>
      )}

      <Text style={styles.note}>
        Note: Different colors represent different predicted
        pixel categories. This model uses Pascal VOC classes.
      </Text>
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
    gap: 8,
    marginBottom: 18,
  },

  readyText: {
    color: '#15803d',
    fontSize: 16,
    fontWeight: 'bold',
  },

  statusText: {
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 8,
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

  segmentButton: {
    backgroundColor: '#15803d',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 20,
  },

  disabledButton: {
    opacity: 0.45,
  },

  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },

  loadingRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 15,
    gap: 8,
  },

  previewSection: {
    marginTop: 22,
    alignItems: 'center',
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#111827',
    alignSelf: 'flex-start',
    marginBottom: 12,
  },

  toggleButton: {
    backgroundColor: '#374151',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
  },

  toggleText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },

  statsCard: {
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 10,
    width: '100%',
    marginTop: 14,
  },

  statText: {
    color: '#374151',
    marginVertical: 4,
  },

  note: {
    color: '#6b7280',
    fontSize: 13,
    marginTop: 24,
    lineHeight: 20,
  },
});
