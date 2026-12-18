import React, { useMemo, useState } from 'react';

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
  useInstanceSegmenter,
} from 'react-native-executorch';

import {
  Canvas,
  Image as SkiaImage,
  Skia,
  AlphaType,
  ColorType,
  BlendColor,
  Rect,
  useImage,
} from '@shopify/react-native-skia';

const MASK_COLORS = [
  '#FF3B30',
  '#007AFF',
  '#34C759',
  '#FF9500',
  '#AF52DE',
  '#00C7BE',
  '#FF2D55',
  '#5856D6',
  '#A2845E',
  '#64D2FF',
];

// Convert an ExecuTorch grayscale or RGBA mask into a Skia image.
function createMaskImage(mask) {
  if (!mask?.data || !mask.width || !mask.height) {
    return null;
  }

  try {
    const data =
      mask.data instanceof Uint8Array
        ? mask.data
        : new Uint8Array(mask.data);

    let colorType;
    let bytesPerPixel;

    if (mask.format === 'gray') {
      colorType = ColorType.Alpha_8;
      bytesPerPixel = 1;
    } else if (mask.format === 'rgba') {
      colorType = ColorType.RGBA_8888;
      bytesPerPixel = 4;
    } else {
      console.log('Unsupported mask format:', mask.format);
      return null;
    }

    const expectedLength =
      mask.width * mask.height * bytesPerPixel;

    if (data.length !== expectedLength) {
      console.log('Mask data length mismatch:', {
        format: mask.format,
        width: mask.width,
        height: mask.height,
        expected: expectedLength,
        actual: data.length,
      });
      return null;
    }

    const skiaData = Skia.Data.fromBytes(data);

    return Skia.Image.MakeImage(
      {
        width: mask.width,
        height: mask.height,
        colorType,
        alphaType: AlphaType.Premul,
      },
      skiaData,
      mask.width * bytesPerPixel
    );
  } catch (err) {
    console.log('Mask conversion error:', err);
    return null;
  }
}

export default function InstanceSegmentationScreen() {
  const { width: windowWidth } = useWindowDimensions();

  // YOLO26 Nano predicts object classes as well as instance masks.
  const segmenter = useInstanceSegmenter(
    models.instanceSegmentation.YOLO26.NANO.SIZE_384.DEFAULT
  );

  const [imageUri, setImageUri] = useState(null);
  const [instances, setInstances] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [debugInfo, setDebugInfo] = useState('');

  const skiaImage = useImage(imageUri);

  // Display at most 10 masks to reduce memory use.
  const visibleInstances = useMemo(() => {
    return instances.slice(0, 10).map((item, index) => ({
      ...item,
      maskImage: createMaskImage(item.mask),
      maskColor: MASK_COLORS[index % MASK_COLORS.length],
    }));
  }, [instances]);

  // Preserve the original image aspect ratio.
  const previewSize = useMemo(() => {
    if (!skiaImage) {
      return { width: 300, height: 250 };
    }

    const originalWidth = skiaImage.width();
    const originalHeight = skiaImage.height();

    const availableWidth = Math.min(windowWidth - 40, 360);
    const availableHeight = 500;

    const scale = Math.min(
      availableWidth / originalWidth,
      availableHeight / originalHeight
    );

    return {
      width: originalWidth * scale,
      height: originalHeight * scale,
    };
  }, [skiaImage, windowWidth]);

  const scaleX = skiaImage
    ? previewSize.width / skiaImage.width()
    : 1;

  const scaleY = skiaImage
    ? previewSize.height / skiaImage.height()
    : 1;

  const pickImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setError('Please allow gallery access.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 1,
      });

      if (!result.canceled && result.assets?.length > 0) {
        setImageUri(result.assets[0].uri);
        setInstances([]);
        setDebugInfo('');
        setError('');
      }
    } catch (err) {
      setError(err.message || 'Unable to open image gallery.');
    }
  };

  const runSegmentation = async () => {
    if (!skiaImage) {
      setError('Please wait for the image to load.');
      return;
    }

    if (!segmenter.isReady || !segmenter.segmentInstances) {
      setError('The YOLO26 instance segmentation model is not ready.');
      return;
    }

    setProcessing(true);
    setError('');
    setInstances([]);
    setDebugInfo('');

    try {
      const pixels = skiaImage.readPixels();

      if (!pixels) {
        throw new Error('Unable to read image pixels.');
      }

      const imageBuffer = {
        data: pixels,
        width: skiaImage.width(),
        height: skiaImage.height(),
        format: 'rgba',
        layout: 'hwc',
      };

      const result = await segmenter.segmentInstances(imageBuffer, {
        confidenceThreshold: 0.5,
        iouThreshold: 0.45,
        maskThreshold: 0.5,
      });

      const firstObject = result[0];
      const firstMask = firstObject?.mask;

      const diagnostic = {
        model: 'YOLO26 Nano - 384',
        totalObjects: result.length,
        firstObject: firstObject
          ? {
              label: firstObject.label,
              confidence: firstObject.confidence,
              boundingBox: firstObject.box,
              mask: firstMask
                ? {
                    width: firstMask.width,
                    height: firstMask.height,
                    format: firstMask.format,
                    layout: firstMask.layout,
                    dataType: firstMask.data?.constructor?.name,
                    dataLength: firstMask.data?.length,
                  }
                : null,
            }
          : null,
      };

      console.log(
        'YOLO26 INSTANCE SEGMENTATION:',
        JSON.stringify(diagnostic, null, 2)
      );

      setDebugInfo(JSON.stringify(diagnostic, null, 2));
      setInstances(result);
    } catch (err) {
      console.log('YOLO26 SEGMENTATION ERROR:', err);
      setError(err.message || 'Instance segmentation failed.');
    } finally {
      setProcessing(false);
    }
  };

  // Position full-image masks over the complete image.
  // Position cropped masks inside their corresponding bounding boxes.
  const getMaskPlacement = (item) => {
    if (!skiaImage || !item.maskImage || !item.box) {
      return null;
    }

    const maskWidth = item.maskImage.width();
    const maskHeight = item.maskImage.height();

    const originalWidth = skiaImage.width();
    const originalHeight = skiaImage.height();

    const isFullImageMask =
      maskWidth === originalWidth &&
      maskHeight === originalHeight;

    if (isFullImageMask) {
      return {
        x: 0,
        y: 0,
        width: previewSize.width,
        height: previewSize.height,
      };
    }

    return {
      x: item.box.xmin * scaleX,
      y: item.box.ymin * scaleY,
      width: (item.box.xmax - item.box.xmin) * scaleX,
      height: (item.box.ymax - item.box.ymin) * scaleY,
    };
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Instance Segmentation</Text>

      <Text style={styles.description}>
        Identify individual objects by name and display their
        coloured masks, bounding boxes and confidence scores.
      </Text>

      <View style={styles.modelBox}>
        {segmenter.isReady ? (
          <Text style={styles.ready}>
            YOLO26 Nano Model Ready
          </Text>
        ) : segmenter.error ? (
          <Text style={styles.error}>
            Model Error: {String(segmenter.error)}
          </Text>
        ) : (
          <>
            <ActivityIndicator size="small" color="#2563eb" />
            <Text style={styles.modelText}>
              Downloading YOLO26 model...{' '}
              {Math.round(segmenter.downloadProgress)}%
            </Text>
          </>
        )}
      </View>

      <TouchableOpacity
        style={styles.button}
        onPress={pickImage}
      >
        <Text style={styles.buttonText}>Choose Image</Text>
      </TouchableOpacity>

      {imageUri && (
        <>
          <Text style={styles.heading}>
            {instances.length > 0
              ? 'Instance Segmentation Result'
              : 'Original Image'}
          </Text>

          {skiaImage ? (
            <View
              style={[
                styles.previewContainer,
                {
                  width: previewSize.width,
                  height: previewSize.height,
                },
              ]}
            >
              <Canvas
                style={{
                  width: previewSize.width,
                  height: previewSize.height,
                }}
              >
                {/* Original image */}
                <SkiaImage
                  image={skiaImage}
                  x={0}
                  y={0}
                  width={previewSize.width}
                  height={previewSize.height}
                  fit="fill"
                />

                {/* Coloured object masks */}
                {visibleInstances.map((item, index) => {
                  const placement = getMaskPlacement(item);

                  if (!item.maskImage || !placement) {
                    return null;
                  }

                  return (
                    <SkiaImage
                      key={`mask-${index}`}
                      image={item.maskImage}
                      x={placement.x}
                      y={placement.y}
                      width={placement.width}
                      height={placement.height}
                      fit="fill"
                    >
                      <BlendColor
                        color={item.maskColor}
                        mode="srcIn"
                      />
                    </SkiaImage>
                  );
                })}

                {/* Bounding boxes */}
                {visibleInstances.map((item, index) => {
                  if (!item.box) {
                    return null;
                  }

                  return (
                    <Rect
                      key={`box-${index}`}
                      x={item.box.xmin * scaleX}
                      y={item.box.ymin * scaleY}
                      width={
                        (item.box.xmax - item.box.xmin) * scaleX
                      }
                      height={
                        (item.box.ymax - item.box.ymin) * scaleY
                      }
                      color={item.maskColor}
                      style="stroke"
                      strokeWidth={2}
                    />
                  );
                })}
              </Canvas>

              {/* Object name and confidence labels */}
              {visibleInstances.map((item, index) => {
                if (!item.box) {
                  return null;
                }

                const left = Math.max(
                  0,
                  Math.min(
                    previewSize.width - 120,
                    item.box.xmin * scaleX
                  )
                );

                const top = Math.max(
                  0,
                  item.box.ymin * scaleY - 25
                );

                return (
                  <View
                    key={`label-${index}`}
                    pointerEvents="none"
                    style={[
                      styles.objectLabel,
                      {
                        left,
                        top,
                        backgroundColor: item.maskColor,
                      },
                    ]}
                  >
                    <Text style={styles.objectLabelText}>
                      {item.label || 'Unknown'}{' '}
                      {(item.confidence * 100).toFixed(0)}%
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <ActivityIndicator
              size="large"
              color="#2563eb"
            />
          )}

          <TouchableOpacity
            style={[
              styles.button,
              (!segmenter.isReady || processing || !skiaImage) &&
                styles.disabledButton,
            ]}
            onPress={runSegmentation}
            disabled={
              !segmenter.isReady || processing || !skiaImage
            }
          >
            <Text style={styles.buttonText}>
              {processing
                ? 'Processing...'
                : 'Run Instance Segmentation'}
            </Text>
          </TouchableOpacity>
        </>
      )}

      {processing && (
        <ActivityIndicator
          size="large"
          color="#2563eb"
          style={styles.loader}
        />
      )}

      {instances.length > 0 && (
        <View style={styles.summaryBox}>
          <Text style={styles.summaryTitle}>
            Detected Objects ({instances.length})
          </Text>

          <Text style={styles.summaryText}>
            Showing the first {visibleInstances.length} objects
            with their class names, confidence scores and masks.
          </Text>

          {visibleInstances.map((item, index) => (
            <View
              key={`detail-${index}`}
              style={styles.objectRow}
            >
              <View
                style={[
                  styles.colorDot,
                  { backgroundColor: item.maskColor },
                ]}
              />

              <View style={styles.objectInfo}>
                <Text style={styles.objectName}>
                  {index + 1}. {item.label || 'Unknown object'}
                </Text>

                <Text style={styles.detail}>
                  Confidence: {(item.confidence * 100).toFixed(1)}%
                </Text>
              </View>
            </View>
          ))}

          {visibleInstances.every((item) => !item.maskImage) && (
            <Text style={styles.error}>
              The objects were detected, but their masks could
              not be converted. Check the debugger logs.
            </Text>
          )}
        </View>
      )}

      {instances.length === 0 &&
        !processing &&
        imageUri &&
        !error && (
          <Text style={styles.noResults}>
            No objects detected yet. Tap the button to start.
          </Text>
        )}

      {debugInfo !== '' && (
        <View style={styles.debugBox}>
          <Text style={styles.debugTitle}>
            MODEL DEBUG INFORMATION
          </Text>
          <Text style={styles.debugText}>{debugInfo}</Text>
        </View>
      )}

      {!!error && <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    paddingBottom: 40,
  },
  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#222',
    marginTop: 20,
  },
  description: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  modelBox: {
    width: '100%',
    padding: 15,
    backgroundColor: '#e8efff',
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 20,
  },
  ready: {
    color: 'green',
    fontWeight: 'bold',
  },
  modelText: {
    marginTop: 8,
    color: '#333',
  },
  button: {
    backgroundColor: '#2563eb',
    padding: 14,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
    marginVertical: 10,
  },
  disabledButton: {
    backgroundColor: '#999',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  heading: {
    fontSize: 19,
    fontWeight: 'bold',
    marginTop: 22,
    marginBottom: 12,
    color: '#222',
  },
  previewContainer: {
    position: 'relative',
    backgroundColor: '#222',
    overflow: 'hidden',
    borderRadius: 8,
  },
  objectLabel: {
    position: 'absolute',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 4,
  },
  objectLabelText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  summaryBox: {
    width: '100%',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    marginTop: 15,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#222',
    marginBottom: 8,
  },
  summaryText: {
    fontSize: 13,
    color: '#555',
    marginBottom: 10,
  },
  objectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  colorDot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    marginRight: 10,
  },
  objectInfo: {
    flex: 1,
  },
  objectName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#2563eb',
  },
  detail: {
    fontSize: 13,
    color: '#555',
    marginTop: 3,
  },
  loader: {
    margin: 20,
  },
  noResults: {
    color: '#666',
    marginTop: 20,
    textAlign: 'center',
  },
  error: {
    color: 'red',
    marginTop: 15,
    textAlign: 'center',
  },
  debugBox: {
    width: '100%',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    marginTop: 15,
    borderWidth: 1,
    borderColor: '#2563eb',
  },
  debugTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#2563eb',
  },
  debugText: {
    fontSize: 12,
    color: '#222',
    fontFamily: 'monospace',
  },
});