import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Path } from 'react-native-svg';
import {
  Canvas,
  Image as SkiaImage,
  Skia,
  ColorType,
  AlphaType,
  useImage,
} from '@shopify/react-native-skia';
import {
  models,
  useInpainter,
} from 'react-native-executorch';

export default function ImageInpaintingScreen() {
  const { width: windowWidth } = useWindowDimensions();

  const inpainter = useInpainter(models.inpainting.MIGAN.DEFAULT);

  const [imageUri, setImageUri] = useState(null);
  const [outputImage, setOutputImage] = useState(null);
  const [strokes, setStrokes] = useState([]);
  const [currentStroke, setCurrentStroke] = useState([]);
  const [brushSize, setBrushSize] = useState(24);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const sourceImage = useImage(imageUri);

  // Calculate preview dimensions while preserving the original aspect ratio.
  const preview = useMemo(() => {
    if (!sourceImage) return null;

    const originalWidth = sourceImage.width();
    const originalHeight = sourceImage.height();

    const maxWidth = Math.min(windowWidth - 40, 360);
    const maxHeight = 480;

    const scale = Math.min(
      maxWidth / originalWidth,
      maxHeight / originalHeight
    );

    return {
      width: originalWidth * scale,
      height: originalHeight * scale,
      originalWidth,
      originalHeight,
    };
  }, [sourceImage, windowWidth]);

  const paths = useMemo(() => {
    return [...strokes, currentStroke]
      .filter((stroke) => stroke.length > 0)
      .map((stroke) => {
        const d = stroke
          .map((point, index) =>
            `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
          )
          .join(' ');

        return d;
      });
  }, [strokes, currentStroke]);

  const chooseImage = async () => {
    try {
      setError('');
      setMessage('');

      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setError('Gallery permission is required.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 1,
      });

      if (result.canceled || !result.assets?.length) return;

      setImageUri(result.assets[0].uri);
      setOutputImage(null);
      setStrokes([]);
      setCurrentStroke([]);
    } catch (e) {
      setError(e.message || 'Could not select image.');
    }
  };

  const startStroke = (event) => {
    if (!preview || loading || outputImage) return;

    const { locationX, locationY } = event.nativeEvent;

    setCurrentStroke([
      {
        x: locationX,
        y: locationY,
      },
    ]);
  };

  const moveStroke = (event) => {
    if (!preview || loading || outputImage) return;

    const { locationX, locationY } = event.nativeEvent;

    setCurrentStroke((previous) => {
      if (previous.length === 0) return previous;

      return [
        ...previous,
        {
          x: locationX,
          y: locationY,
        },
      ];
    });
  };

  const finishStroke = () => {
    setCurrentStroke((previous) => {
      if (previous.length > 0) {
        setStrokes((old) => [...old, previous]);
      }
      return [];
    });
  };

  const undoStroke = () => {
    setStrokes((previous) => previous.slice(0, -1));
  };

  const clearMask = () => {
    setStrokes([]);
    setCurrentStroke([]);
  };

  // Convert the original image to an RGBA ImageBuffer.
  const createImageBuffer = (image) => {
    const width = image.width();
    const height = image.height();

    const pixels = image.readPixels();

    if (!pixels || pixels.length !== width * height * 4) {
      throw new Error(
        `Unexpected image pixel data. Expected ${width * height * 4} bytes.`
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

  // Draw white pixels into a grayscale mask wherever the user painted.
  const createMaskBuffer = (width, height) => {
    const mask = new Uint8Array(width * height);

    const allStrokes = [...strokes, currentStroke];

    const scaleX = width / preview.width;
    const scaleY = height / preview.height;

    const radiusX = Math.max(1, (brushSize / 2) * scaleX);
    const radiusY = Math.max(1, (brushSize / 2) * scaleY);

    const paintCircle = (cx, cy) => {
      const minX = Math.max(0, Math.floor(cx - radiusX));
      const maxX = Math.min(width - 1, Math.ceil(cx + radiusX));
      const minY = Math.max(0, Math.floor(cy - radiusY));
      const maxY = Math.min(height - 1, Math.ceil(cy + radiusY));

      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = (x - cx) / radiusX;
          const dy = (y - cy) / radiusY;

          if (dx * dx + dy * dy <= 1) {
            mask[y * width + x] = 255;
          }
        }
      }
    };

    allStrokes.forEach((stroke) => {
      if (!stroke.length) return;

      const points = stroke.map((point) => ({
        x: point.x * scaleX,
        y: point.y * scaleY,
      }));

      if (points.length === 1) {
        paintCircle(points[0].x, points[0].y);
        return;
      }

      for (let i = 0; i < points.length - 1; i++) {
        const start = points[i];
        const end = points[i + 1];

        const dx = end.x - start.x;
        const dy = end.y - start.y;

        const distance = Math.sqrt(dx * dx + dy * dy);
        const steps = Math.max(1, Math.ceil(distance / 2));

        for (let step = 0; step <= steps; step++) {
          const t = step / steps;

          paintCircle(
            start.x + dx * t,
            start.y + dy * t
          );
        }
      }
    });

    return {
      data: mask,
      width,
      height,
      format: 'gray',
      layout: 'hwc',
    };
  };

  const createOutputImage = (buffer) => {
    const data = Skia.Data.fromBytes(buffer.data);

    const image = Skia.Image.MakeImage(
      {
        width: buffer.width,
        height: buffer.height,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Unpremul,
      },
      data,
      buffer.width * 4
    );

    if (!image) {
      throw new Error('Could not create output image.');
    }

    return image;
  };

  const runInpainting = async () => {
    if (!sourceImage || !preview) {
      setError('Please select an image first.');
      return;
    }

    if (!inpainter.isReady || !inpainter.inpaint) {
      setError('Inpainting model is not ready yet.');
      return;
    }

    setError('');
    setMessage('');
    setLoading(true);

    try {
      const imageBuffer = createImageBuffer(sourceImage);

      const maskBuffer = createMaskBuffer(
        imageBuffer.width,
        imageBuffer.height
      );

      const paintedPixels = maskBuffer.data.reduce(
        (count, value) => count + (value > 0 ? 1 : 0),
        0
      );

      if (paintedPixels === 0) {
        setMessage('Paint over an object before pressing Inpaint.');
        return;
      }

      console.log('Original image:', {
        width: imageBuffer.width,
        height: imageBuffer.height,
        format: imageBuffer.format,
      });

      console.log('Mask:', {
        width: maskBuffer.width,
        height: maskBuffer.height,
        format: maskBuffer.format,
        paintedPixels,
      });

      const result = await inpainter.inpaint(
        imageBuffer,
        maskBuffer
      );

      console.log('Inpainting completed:', {
        width: result.width,
        height: result.height,
        format: result.format,
        bytes: result.data.byteLength,
      });

      const generatedImage = createOutputImage(result);

      setOutputImage(generatedImage);
      setMessage('Inpainting completed successfully.');
    } catch (e) {
      console.error('Inpainting error:', e);
      setError(e.message || 'Inpainting failed.');
    } finally {
      setLoading(false);
    }
  };

  const resetResult = () => {
    setOutputImage(null);
    setMessage('');
    setError('');
  };

  const changeBrushSize = (amount) => {
    setBrushSize((previous) =>
      Math.max(6, Math.min(70, previous + amount))
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>AI Image Inpainting</Text>

      <Text style={styles.description}>
        Select a photo and paint over an unwanted object.
        The AI will try to fill the painted region using the
        surrounding image.
      </Text>

      <View style={styles.modelBox}>
        <Text style={styles.modelText}>
          {inpainter.isReady
            ? 'Model ready'
            : `Downloading model: ${Math.round(
                inpainter.downloadProgress || 0
              )}%`}
        </Text>

        {!inpainter.isReady && (
          <View style={styles.progressBackground}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${inpainter.downloadProgress || 0}%`,
                },
              ]}
            />
          </View>
        )}

        {inpainter.error && (
          <Text style={styles.error}>
            {String(inpainter.error.message || inpainter.error)}
          </Text>
        )}
      </View>

      <TouchableOpacity
        style={styles.selectButton}
        onPress={chooseImage}
        disabled={loading}
      >
        <Text style={styles.buttonText}>
          Select Image
        </Text>
      </TouchableOpacity>

      {sourceImage && preview && (
        <>
          <Text style={styles.sectionTitle}>
            {outputImage ? 'Inpainted Result' : 'Paint the Object'}
          </Text>

          <View
            style={[
              styles.previewContainer,
              {
                width: preview.width,
                height: preview.height,
              },
            ]}
          >
            <Canvas
              style={{
                width: preview.width,
                height: preview.height,
              }}
            >
              <SkiaImage
                image={outputImage || sourceImage}
                x={0}
                y={0}
                width={preview.width}
                height={preview.height}
                fit="fill"
              />
            </Canvas>

            {!outputImage && (
              <View
                style={[
                  styles.touchLayer,
                  {
                    width: preview.width,
                    height: preview.height,
                  },
                ]}
                onTouchStart={startStroke}
                onTouchMove={moveStroke}
                onTouchEnd={finishStroke}
                onTouchCancel={finishStroke}
              >
                <Svg
                  width={preview.width}
                  height={preview.height}
                  pointerEvents="none"
                >
                  {paths.map((path, index) => (
                    <Path
                      key={index}
                      d={path}
                      stroke="#ff3030"
                      strokeWidth={brushSize}
                      strokeOpacity={0.55}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  ))}
                </Svg>
              </View>
            )}
          </View>

          {!outputImage && (
            <>
              <Text style={styles.hint}>
                Paint over the entire unwanted object, including
                a little space around its edges.
              </Text>

              <View style={styles.brushControls}>
                <Text style={styles.brushLabel}>
                  Brush size: {brushSize}
                </Text>

                <View style={styles.brushButtons}>
                  <TouchableOpacity
                    style={styles.smallButton}
                    onPress={() => changeBrushSize(-4)}
                  >
                    <Text style={styles.smallButtonText}>−</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.smallButton}
                    onPress={() => changeBrushSize(4)}
                  >
                    <Text style={styles.smallButtonText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={undoStroke}
                  disabled={strokes.length === 0}
                >
                  <Text style={styles.buttonText}>Undo</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={clearMask}
                >
                  <Text style={styles.buttonText}>Clear Mask</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[
                  styles.inpaintButton,
                  (!inpainter.isReady || loading) &&
                    styles.disabledButton,
                ]}
                onPress={runInpainting}
                disabled={!inpainter.isReady || loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>
                    Inpaint Image
                  </Text>
                )}
              </TouchableOpacity>
            </>
          )}

          {outputImage && (
            <TouchableOpacity
              style={styles.selectButton}
              onPress={resetResult}
            >
              <Text style={styles.buttonText}>
                Back to Original / Edit Mask
              </Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {!!message && (
        <Text style={styles.success}>{message}</Text>
      )}

      {!!error && (
        <Text style={styles.error}>{error}</Text>
      )}

      {loading && (
        <Text style={styles.hint}>
          AI is reconstructing the painted region. Please wait...
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101114',
  },
  content: {
    alignItems: 'center',
    padding: 20,
    paddingBottom: 50,
  },
  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#ffffff',
    marginTop: 15,
  },
  description: {
    color: '#b9bbc2',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 20,
  },
  modelBox: {
    width: '100%',
    backgroundColor: '#202229',
    borderRadius: 10,
    padding: 12,
    marginBottom: 18,
  },
  modelText: {
    color: '#ffffff',
    fontSize: 14,
    marginBottom: 8,
  },
  progressBackground: {
    height: 7,
    backgroundColor: '#41434b',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: 7,
    backgroundColor: '#36b879',
  },
  selectButton: {
    backgroundColor: '#3478f6',
    padding: 14,
    borderRadius: 9,
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  sectionTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  previewContainer: {
    backgroundColor: '#252830',
    overflow: 'hidden',
    borderRadius: 8,
  },
  touchLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  hint: {
    color: '#b9bbc2',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 10,
    lineHeight: 19,
  },
  brushControls: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 14,
  },
  brushLabel: {
    color: '#ffffff',
    fontSize: 15,
  },
  brushButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  smallButton: {
    width: 42,
    height: 38,
    backgroundColor: '#343741',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallButtonText: {
    color: '#ffffff',
    fontSize: 24,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginBottom: 12,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#444752',
    padding: 13,
    borderRadius: 8,
    alignItems: 'center',
  },
  inpaintButton: {
    backgroundColor: '#168c58',
    padding: 15,
    borderRadius: 9,
    width: '100%',
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
  success: {
    color: '#55d99a',
    marginTop: 15,
    textAlign: 'center',
  },
  error: {
    color: '#ff6666',
    marginTop: 12,
    textAlign: 'center',
  },
});
