
import React, { useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  models,
  useClassifier,
} from 'react-native-executorch';

import {
  useImage,
  ColorType,
  AlphaType,
} from '@shopify/react-native-skia';

export default function ImageClassificationScreen() {
  const classifier = useClassifier(
    models.classification.EFFICIENTNET_V2_S.DEFAULT
  );

  const [imageUri, setImageUri] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Skia loads the selected image asynchronously.
  const skiaImage = useImage(imageUri);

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
      setErrorMessage(error.message || 'Unable to select image.');
    }
  };

  // Convert Skia image into ExecuTorch ImageBuffer
  const convertToImageBuffer = async (image) => {
    const width = image.width();
    const height = image.height();

    // Request 8-bit RGBA pixel data.
    // await works whether readPixels returns a value or a Promise.
    const pixels = await image.readPixels(0, 0, {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });

    if (!pixels || !(pixels instanceof Uint8Array)) {
      throw new Error(
        'Skia could not return 8-bit RGBA pixel data.'
      );
    }

    const expectedBytes = width * height * 4;

    console.log('Image width:', width);
    console.log('Image height:', height);
    console.log('Pixel data bytes:', pixels.byteLength);
    console.log('Expected bytes:', expectedBytes);

    if (pixels.byteLength !== expectedBytes) {
      throw new Error(
        `Pixel data size mismatch. Received ${pixels.byteLength} bytes; expected ${expectedBytes}.`
      );
    }

    return {
      data: pixels,
      width,
      height,
      format: 'rgba',
      layout: 'hwc',
    };
  };

  // Run classification
  const classifyImage = async () => {
    if (!imageUri || !skiaImage || !classifier.isReady) {
      setErrorMessage(
        'Please wait until the image and model are ready.'
      );
      return;
    }

    if (!classifier.classify) {
      setErrorMessage('Classifier is not available yet.');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage('');
      setResults([]);

      // Step 1: Convert selected image into pixel buffer
      const imageBuffer = await convertToImageBuffer(skiaImage);

      // Step 2: Run ExecuTorch classification
      const predictions = await classifier.classify(
        imageBuffer,
        { topk: 5 }
      );

      // Step 3: Display predictions
      setResults(predictions || []);

    } catch (error) {
      console.error('Classification error:', error);

      setErrorMessage(
        error.message || 'Image classification failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>

      <Text style={styles.title}>
        Image Classification
      </Text>

      <Text style={styles.subtitle}>
        Powered by React Native ExecuTorch
      </Text>

      {/* Model status */}
      <View style={styles.modelBox}>

        {classifier.isReady ? (
          <Text style={styles.ready}>
            AI Model Ready
          </Text>
        ) : (
          <>
            <ActivityIndicator size="large" color="#2563EB" />

            <Text style={styles.modelText}>
              Loading AI Model...
            </Text>

            <Text style={styles.progress}>
              {Math.round(classifier.downloadProgress || 0)}%
            </Text>
          </>
        )}

        {classifier.error && (
          <Text style={styles.error}>
            {classifier.error.message}
          </Text>
        )}

      </View>

      {/* Gallery button */}
      <TouchableOpacity
        style={styles.pickButton}
        onPress={selectImage}
        disabled={loading}
      >
        <Text style={styles.buttonText}>
          Select Image from Gallery
        </Text>
      </TouchableOpacity>

      {/* Image preview */}
      {imageUri && (
        <>
          <Image
            source={{ uri: imageUri }}
            style={styles.image}
            resizeMode="contain"
          />

          {!skiaImage && (
            <Text style={styles.modelText}>
              Preparing image...
            </Text>
          )}

          <TouchableOpacity
            style={[
              styles.classifyButton,
              (!classifier.isReady || !skiaImage || loading) &&
                styles.disabledButton,
            ]}
            onPress={classifyImage}
            disabled={
              !classifier.isReady || !skiaImage || loading
            }
          >
            <Text style={styles.buttonText}>
              Classify Image
            </Text>
          </TouchableOpacity>
        </>
      )}

      {/* Processing indicator */}
      {loading && (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#2563EB" />

          <Text style={styles.modelText}>
            Analyzing Image...
          </Text>
        </View>
      )}

      {/* Error message */}
      {errorMessage !== '' && (
        <Text style={styles.error}>
          {errorMessage}
        </Text>
      )}

      {/* Classification results */}
      {results.length > 0 && (
        <View style={styles.resultBox}>

          <Text style={styles.resultTitle}>
            Classification Results
          </Text>

          {results.map((item, index) => (
            <View
              key={`${item.label}-${index}`}
              style={styles.resultItem}
            >

              <Text style={styles.label}>
                {index + 1}. {item.label.replace(/_/g, ' ')}
              </Text>

              <Text style={styles.confidence}>
                {(item.confidence * 100).toFixed(2)}%
              </Text>

              <View style={styles.progressBackground}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(
                        100,
                        Math.max(0, item.confidence * 100)
                      )}%`,
                    },
                  ]}
                />
              </View>

            </View>
          ))}

        </View>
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

  classifyButton: {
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

  image: {
    width: '100%',
    height: 250,
    marginTop: 20,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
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
    marginBottom: 18,
  },

  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#334155',
  },

  confidence: {
    fontSize: 14,
    color: '#2563EB',
    marginTop: 5,
  },

  progressBackground: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 5,
    marginTop: 7,
    overflow: 'hidden',
  },

  progressFill: {
    height: 8,
    backgroundColor: '#2563EB',
    borderRadius: 5,
  },

  error: {
    color: '#DC2626',
    marginTop: 15,
    textAlign: 'center',
  },
});
