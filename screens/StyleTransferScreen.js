
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  models,
  useStyleTransfer,
} from 'react-native-executorch';

import {
  Canvas,
  Image as SkiaImage,
  Skia,
  AlphaType,
  ColorType,
  useImage,
} from '@shopify/react-native-skia';

// Change this preset to try another artistic style.
const STYLE_MODEL = models.styleTransfer.CANDY.DEFAULT;

// Available alternatives:
// models.styleTransfer.MOSAIC.DEFAULT
// models.styleTransfer.RAIN_PRINCESS.DEFAULT
// models.styleTransfer.UDNIE.DEFAULT

function createSkiaImage(buffer) {
  if (!buffer?.data || !buffer.width || !buffer.height) {
    return null;
  }

  try {
    const data =
      buffer.data instanceof Uint8Array
        ? buffer.data
        : new Uint8Array(buffer.data);

    const expectedLength = buffer.width * buffer.height * 4;

    if (data.length !== expectedLength) {
      console.log('RGBA data size mismatch:', {
        expected: expectedLength,
        actual: data.length,
      });
      return null;
    }

    const skiaData = Skia.Data.fromBytes(data);

    return Skia.Image.MakeImage(
      {
        width: buffer.width,
        height: buffer.height,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Unpremul,
      },
      skiaData,
      buffer.width * 4
    );
  } catch (error) {
    console.log('Skia image creation error:', error);
    return null;
  }
}

export default function StyleTransferScreen() {
  const { width: windowWidth } = useWindowDimensions();

  const styler = useStyleTransfer(STYLE_MODEL);

  const [imageUri, setImageUri] = useState(null);
  const [styledImage, setStyledImage] = useState(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingTime, setProcessingTime] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const originalImage = useImage(imageUri);

  const previewSize = useMemo(() => {
    if (!originalImage) return null;

    const originalWidth = originalImage.width();
    const originalHeight = originalImage.height();

    const availableWidth = Math.min(windowWidth - 40, 380);
    const availableHeight = 440;

    const scale = Math.min(
      availableWidth / originalWidth,
      availableHeight / originalHeight
    );

    return {
      width: originalWidth * scale,
      height: originalHeight * scale,
    };
  }, [originalImage, windowWidth]);

  // Select and crop an image.
  const selectImage = async () => {
    try {
      setErrorMessage('');

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 1,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      setImageUri(result.assets[0].uri);
      setStyledImage(null);
      setProcessingTime(null);
    } catch (error) {
      console.log('Image picker error:', error);
      setErrorMessage(error.message || 'Could not select image.');
    }
  };

  // Convert the selected image into an ExecuTorch ImageBuffer.
  const createInputBuffer = () => {
    if (!originalImage) {
      throw new Error('Image is not loaded yet.');
    }

    const pixels = originalImage.readPixels();

    if (!pixels) {
      throw new Error('Could not read image pixels.');
    }

    const width = originalImage.width();
    const height = originalImage.height();

    const data =
      pixels instanceof Uint8Array
        ? pixels
        : new Uint8Array(pixels);

    const expectedLength = width * height * 4;

    if (data.length !== expectedLength) {
      throw new Error(
        `Image pixel size mismatch. Expected ${expectedLength}, received ${data.length}.`
      );
    }

    return {
      data,
      width,
      height,
      format: 'rgba',
      layout: 'hwc',
    };
  };

  // Apply the selected neural style.
  const applyStyle = async () => {
    if (!styler.isReady || !styler.transferStyle) {
      setErrorMessage('Style transfer model is not ready.');
      return;
    }

    if (!originalImage) {
      setErrorMessage('Please wait until the image finishes loading.');
      return;
    }

    try {
      setIsProcessing(true);
      setErrorMessage('');
      setStyledImage(null);

      const startTime = Date.now();

      const imageBuffer = createInputBuffer();

      const result = await styler.transferStyle(imageBuffer);

      const elapsed = Date.now() - startTime;

      console.log('Style transfer completed:', {
        width: result.width,
        height: result.height,
        format: result.format,
        dataLength: result.data?.length,
      });

      const outputImage = createSkiaImage(result);

      if (!outputImage) {
        throw new Error('Could not create the styled image.');
      }

      setStyledImage(outputImage);
      setProcessingTime(elapsed);
    } catch (error) {
      console.log('Style transfer error:', error);
      setErrorMessage(error.message || 'Style transfer failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  const modelProgress = Math.round(styler.downloadProgress || 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>Neural Style Transfer</Text>

      <Text style={styles.subtitle}>
        Transform your photos into artistic images using AI.
      </Text>

      {/* Model status */}
      <View style={styles.modelCard}>
        {styler.isReady ? (
          <>
            <Text style={styles.readyText}>
              Model ready
            </Text>
            <Text style={styles.smallText}>
              Candy style transfer is loaded.
            </Text>
          </>
        ) : (
          <>
            <ActivityIndicator size="small" color="#007AFF" />

            <Text style={styles.modelText}>
              Downloading / loading model...
            </Text>

            <Text style={styles.progressText}>
              {modelProgress}%
            </Text>

            <View style={styles.progressBackground}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${modelProgress}%` },
                ]}
              />
            </View>
          </>
        )}

        {styler.error && (
          <Text style={styles.errorText}>
            Model error: {String(styler.error)}
          </Text>
        )}
      </View>

      {/* Image selection */}
      <TouchableOpacity
        style={styles.selectButton}
        onPress={selectImage}
      >
        <Text style={styles.buttonText}>
          Select Image
        </Text>
      </TouchableOpacity>

      {/* Original image */}
      {originalImage && previewSize && (
        <View style={styles.imageSection}>
          <Text style={styles.sectionTitle}>
            Original Image
          </Text>

          <View style={styles.imageContainer}>
            <Canvas
              style={{
                width: previewSize.width,
                height: previewSize.height,
              }}
            >
              <SkiaImage
                image={originalImage}
                x={0}
                y={0}
                width={previewSize.width}
                height={previewSize.height}
                fit="fill"
              />
            </Canvas>
          </View>
        </View>
      )}

      {/* Apply style */}
      {imageUri && (
        <TouchableOpacity
          style={[
            styles.applyButton,
            (!styler.isReady ||
              !originalImage ||
              isProcessing) && styles.disabledButton,
          ]}
          onPress={applyStyle}
          disabled={
            !styler.isReady ||
            !originalImage ||
            isProcessing
          }
        >
          {isProcessing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              Apply Artistic Style
            </Text>
          )}
        </TouchableOpacity>
      )}

      {isProcessing && (
        <Text style={styles.processingText}>
          Applying neural style transfer...
        </Text>
      )}

      {/* Styled result */}
      {styledImage && previewSize && (
        <View style={styles.imageSection}>
          <Text style={styles.sectionTitle}>
            Styled Image
          </Text>

          <View style={styles.imageContainer}>
            <Canvas
              style={{
                width: previewSize.width,
                height: previewSize.height,
              }}
            >
              <SkiaImage
                image={styledImage}
                x={0}
                y={0}
                width={previewSize.width}
                height={previewSize.height}
                fit="fill"
              />
            </Canvas>
          </View>

          <View style={styles.resultCard}>
            <Text style={styles.resultTitle}>
              Style Transfer Completed
            </Text>

            {processingTime !== null && (
              <Text style={styles.smallText}>
                Processing time: {processingTime} ms
              </Text>
            )}

            <Text style={styles.smallText}>
              Output: {styledImage.width()} × {styledImage.height()}
            </Text>
          </View>
        </View>
      )}

      {/* Errors */}
      {!!errorMessage && (
        <Text style={styles.errorText}>
          {errorMessage}
        </Text>
      )}

      {/* Instructions */}
      {!imageUri && (
        <Text style={styles.hint}>
          Select an image to get started.
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  content: {
    padding: 20,
    paddingBottom: 50,
    alignItems: 'center',
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#171717',
    marginTop: 15,
  },

  subtitle: {
    fontSize: 14,
    color: '#666666',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },

  modelCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 18,
    alignItems: 'center',
  },

  readyText: {
    color: '#159447',
    fontSize: 16,
    fontWeight: 'bold',
  },

  modelText: {
    color: '#333333',
    marginTop: 10,
    fontSize: 14,
  },

  progressText: {
    color: '#007AFF',
    marginTop: 8,
    fontWeight: 'bold',
  },

  progressBackground: {
    width: '100%',
    height: 7,
    backgroundColor: '#E5E5E5',
    borderRadius: 10,
    marginTop: 10,
    overflow: 'hidden',
  },

  progressFill: {
    height: 7,
    backgroundColor: '#007AFF',
    borderRadius: 10,
  },

  selectButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 14,
    paddingHorizontal: 25,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
  },

  applyButton: {
    backgroundColor: '#202020',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginTop: 20,
  },

  disabledButton: {
    opacity: 0.45,
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },

  imageSection: {
    width: '100%',
    alignItems: 'center',
    marginTop: 15,
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#222222',
    marginBottom: 12,
  },

  imageContainer: {
    backgroundColor: '#FFFFFF',
    padding: 5,
    borderRadius: 10,
    overflow: 'hidden',
  },

  processingText: {
    marginTop: 12,
    color: '#007AFF',
    fontSize: 14,
  },

  resultCard: {
    backgroundColor: '#FFFFFF',
    width: '100%',
    padding: 15,
    borderRadius: 10,
    marginTop: 15,
  },

  resultTitle: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#159447',
    marginBottom: 8,
  },

  smallText: {
    fontSize: 13,
    color: '#666666',
    marginTop: 5,
  },

  errorText: {
    color: '#D93025',
    marginTop: 15,
    textAlign: 'center',
  },

  hint: {
    color: '#777777',
    marginTop: 20,
  },
});
