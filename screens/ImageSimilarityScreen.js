import React, { useMemo, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  models,
  useImageEmbedder,
} from 'react-native-executorch';

import {
  Canvas,
  Image as SkiaImage,
  useImage,
} from '@shopify/react-native-skia';

// CLIP ViT-B/32 produces a 512-dimensional image embedding.
const IMAGE_MODEL =
  models.imageEmbeddings.CLIP_VIT_BASE_PATCH32.DEFAULT;

// Calculate similarity using the dot product.
// CLIP image embeddings returned by embed() are normalized.
function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) {
    return -1;
  }

  let sum = 0;

  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }

  return sum;
}

export default function ImageSimilarityScreen() {
  const embedder = useImageEmbedder(IMAGE_MODEL);

  const [selectedUri, setSelectedUri] = useState(null);

  // Stored image embeddings.
  const [gallery, setGallery] = useState([]);

  // Similarity results.
  const [matches, setMatches] = useState([]);

  const [isEmbedding, setIsEmbedding] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Load selected image using Skia.
  const selectedImage = useImage(selectedUri);

  const progress = Math.round(embedder.downloadProgress || 0);

  const imageBuffer = useMemo(() => {
    if (!selectedImage) {
      return null;
    }

    try {
      const width = selectedImage.width();
      const height = selectedImage.height();

      const pixels = selectedImage.readPixels();

      if (!pixels) {
        return null;
      }

      const data =
        pixels instanceof Uint8Array
          ? pixels
          : new Uint8Array(pixels);

      if (data.length !== width * height * 4) {
        console.log('Pixel data size mismatch:', {
          width,
          height,
          expected: width * height * 4,
          actual: data.length,
        });

        return null;
      }

      return {
        data,
        width,
        height,
        format: 'rgba',
        layout: 'hwc',
      };
    } catch (error) {
      console.log('Image conversion error:', error);
      return null;
    }
  }, [selectedImage]);

  // Pick an image.
  const selectImage = async () => {
    try {
      setErrorMessage('');
      setMessage('');
      setMatches([]);

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 1,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      setSelectedUri(result.assets[0].uri);
    } catch (error) {
      console.log('Image picker error:', error);
      setErrorMessage(error.message || 'Could not select image.');
    }
  };

  // Generate embedding and add the selected photo to the gallery.
  const addToGallery = async () => {
    if (!embedder.isReady || !embedder.embed) {
      setErrorMessage('Image embedding model is not ready.');
      return;
    }

    if (!imageBuffer) {
      setErrorMessage('Image is still loading or could not be converted.');
      return;
    }

    try {
      setIsEmbedding(true);
      setErrorMessage('');
      setMessage('');
      setMatches([]);

      const startTime = Date.now();

      const vector = await embedder.embed(imageBuffer);

      const elapsed = Date.now() - startTime;

      console.log('Image embedding generated:', {
        dimensions: vector.length,
        firstValues: Array.from(vector.slice(0, 5)),
        processingTime: elapsed,
      });

      const newItem = {
        id: `${Date.now()}-${gallery.length}`,
        uri: selectedUri,
        vector,
        dimensions: vector.length,
      };

      setGallery(previous => [...previous, newItem]);

      setMessage(
        `Image added successfully. Embedding dimensions: ${vector.length}.`
      );
    } catch (error) {
      console.log('Embedding error:', error);
      setErrorMessage(error.message || 'Could not generate embedding.');
    } finally {
      setIsEmbedding(false);
    }
  };

  // Compare the selected image with all stored gallery images.
  const findSimilarImages = async () => {
    if (!embedder.isReady || !embedder.embed) {
      setErrorMessage('Image embedding model is not ready.');
      return;
    }

    if (!imageBuffer) {
      setErrorMessage('Image is still loading or could not be converted.');
      return;
    }

    if (gallery.length === 0) {
      setErrorMessage('Add some images to the gallery first.');
      return;
    }

    try {
      setIsSearching(true);
      setErrorMessage('');
      setMessage('');
      setMatches([]);

      // Generate embedding for the current selected image.
      const queryVector = await embedder.embed(imageBuffer);

      // Compare query image against every stored image.
      const results = gallery
        .map(item => ({
          ...item,
          score: cosineSimilarity(queryVector, item.vector),
        }))
        .sort((a, b) => b.score - a.score);

      console.log(
        'Similarity results:',
        results.map(item => ({
          id: item.id,
          score: item.score,
        }))
      );

      setMatches(results);
      setMessage(`Compared against ${gallery.length} stored images.`);
    } catch (error) {
      console.log('Similarity search error:', error);
      setErrorMessage(error.message || 'Similarity search failed.');
    } finally {
      setIsSearching(false);
    }
  };

  // Remove one image and its embedding from the gallery.
  const removeFromGallery = id => {
    setGallery(previous => previous.filter(item => item.id !== id));
    setMatches(previous => previous.filter(item => item.id !== id));
  };

  // Clear all stored embeddings.
  const clearGallery = () => {
    setGallery([]);
    setMatches([]);
    setMessage('Gallery cleared.');
    setErrorMessage('');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>
        Image Embeddings
      </Text>

      <Text style={styles.subtitle}>
        Generate image embeddings and find visually similar photos.
      </Text>

      {/* Model status */}
      <View style={styles.modelCard}>
        {embedder.isReady ? (
          <>
            <Text style={styles.readyText}>
              Model Ready
            </Text>

            <Text style={styles.smallText}>
              CLIP ViT-B/32 is loaded.
            </Text>
          </>
        ) : (
          <>
            <ActivityIndicator color="#007AFF" />

            <Text style={styles.modelText}>
              Downloading / loading CLIP model...
            </Text>

            <Text style={styles.progressText}>
              {progress}%
            </Text>

            <View style={styles.progressBackground}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${progress}%` },
                ]}
              />
            </View>
          </>
        )}

        {embedder.error && (
          <Text style={styles.errorText}>
            Model error: {String(embedder.error)}
          </Text>
        )}
      </View>

      {/* Select image */}
      <TouchableOpacity
        style={styles.primaryButton}
        onPress={selectImage}
      >
        <Text style={styles.buttonText}>
          Select Image
        </Text>
      </TouchableOpacity>

      {/* Selected image */}
      {selectedUri && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Selected Image
          </Text>

          {selectedImage ? (
            <Canvas
              style={{
                width: 300,
                height:
                  300 *
                  (selectedImage.height() /
                    selectedImage.width()),
              }}
            >
              <SkiaImage
                image={selectedImage}
                x={0}
                y={0}
                width={300}
                height={
                  300 *
                  (selectedImage.height() /
                    selectedImage.width())
                }
                fit="contain"
              />
            </Canvas>
          ) : (
            <ActivityIndicator color="#007AFF" />
          )}

          {selectedImage && (
            <Text style={styles.smallText}>
              {selectedImage.width()} × {selectedImage.height()}
            </Text>
          )}
        </View>
      )}

      {/* Generate embedding */}
      {selectedUri && (
        <TouchableOpacity
          style={[
            styles.primaryButton,
            styles.greenButton,
            (!embedder.isReady ||
              !imageBuffer ||
              isEmbedding ||
              isSearching) && styles.disabledButton,
          ]}
          disabled={
            !embedder.isReady ||
            !imageBuffer ||
            isEmbedding ||
            isSearching
          }
          onPress={addToGallery}
        >
          {isEmbedding ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              Generate Embedding & Add to Gallery
            </Text>
          )}
        </TouchableOpacity>
      )}

      {/* Search similar images */}
      {selectedUri && (
        <TouchableOpacity
          style={[
            styles.primaryButton,
            styles.darkButton,
            (!embedder.isReady ||
              !imageBuffer ||
              gallery.length === 0 ||
              isEmbedding ||
              isSearching) && styles.disabledButton,
          ]}
          disabled={
            !embedder.isReady ||
            !imageBuffer ||
            gallery.length === 0 ||
            isEmbedding ||
            isSearching
          }
          onPress={findSimilarImages}
        >
          {isSearching ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              Find Similar Images
            </Text>
          )}
        </TouchableOpacity>
      )}

      {/* Messages */}
      {!!message && (
        <Text style={styles.successText}>
          {message}
        </Text>
      )}

      {!!errorMessage && (
        <Text style={styles.errorText}>
          {errorMessage}
        </Text>
      )}

      {/* Gallery */}
      <View style={styles.section}>
        <View style={styles.headingRow}>
          <Text style={styles.sectionTitle}>
            Embedding Gallery ({gallery.length})
          </Text>

          {gallery.length > 0 && (
            <TouchableOpacity onPress={clearGallery}>
              <Text style={styles.clearText}>
                Clear
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {gallery.length === 0 ? (
          <Text style={styles.emptyText}>
            No images added yet. Select an image and generate its embedding.
          </Text>
        ) : (
          gallery.map((item, index) => (
            <View key={item.id} style={styles.galleryItem}>
              <Image
                source={{ uri: item.uri }}
                style={styles.thumbnail}
              />

              <View style={styles.galleryInfo}>
                <Text style={styles.galleryTitle}>
                  Image {index + 1}
                </Text>

                <Text style={styles.smallText}>
                  {item.dimensions}-dimensional vector
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => removeFromGallery(item.id)}
              >
                <Text style={styles.removeText}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* Similarity results */}
      {matches.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Similarity Results
          </Text>

          <Text style={styles.smallText}>
            Ranked by similarity to the currently selected image.
          </Text>

          {matches.map((item, index) => (
            <View key={item.id} style={styles.matchItem}>
              <Text style={styles.rank}>
                #{index + 1}
              </Text>

              <Image
                source={{ uri: item.uri }}
                style={styles.matchThumbnail}
              />

              <View style={styles.matchInfo}>
                <Text style={styles.galleryTitle}>
                  Gallery Image {gallery.findIndex(
                    photo => photo.id === item.id
                  ) + 1}
                </Text>

                <Text style={styles.scoreText}>
                  Similarity: {item.score.toFixed(4)}
                </Text>

                <View style={styles.scoreBackground}>
                  <View
                    style={[
                      styles.scoreFill,
                      {
                        width: `${Math.max(
                          0,
                          Math.min(100, item.score * 100)
                        )}%`,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Explanation */}
      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>
          What is an image embedding?
        </Text>

        <Text style={styles.infoText}>
          An image embedding is a numerical representation of an
          image. CLIP converts the image into a vector containing
          512 numbers.
        </Text>

        <Text style={styles.infoText}>
          Images with similar visual or semantic content generally
          have higher similarity scores.
        </Text>

        <Text style={styles.infoText}>
          The embeddings in this example are stored only in memory.
          They are cleared when the app restarts.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F5F8',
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

  primaryButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },

  greenButton: {
    backgroundColor: '#159447',
  },

  darkButton: {
    backgroundColor: '#242424',
  },

  disabledButton: {
    opacity: 0.45,
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
    textAlign: 'center',
  },

  section: {
    width: '100%',
    marginTop: 22,
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#222222',
    marginBottom: 12,
  },

  headingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  smallText: {
    fontSize: 12,
    color: '#777777',
    marginTop: 5,
  },

  galleryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },

  thumbnail: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },

  galleryInfo: {
    flex: 1,
    marginLeft: 12,
  },

  galleryTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#222222',
  },

  removeText: {
    color: '#D93025',
    fontSize: 12,
    fontWeight: 'bold',
  },

  clearText: {
    color: '#D93025',
    fontWeight: 'bold',
    marginBottom: 10,
  },

  emptyText: {
    color: '#777777',
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 10,
  },

  matchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
  },

  rank: {
    width: 28,
    fontWeight: 'bold',
    color: '#007AFF',
  },

  matchThumbnail: {
    width: 65,
    height: 65,
    borderRadius: 8,
  },

  matchInfo: {
    flex: 1,
    marginLeft: 12,
  },

  scoreText: {
    color: '#159447',
    fontSize: 12,
    marginTop: 5,
  },

  scoreBackground: {
    height: 6,
    backgroundColor: '#E5E5E5',
    borderRadius: 10,
    marginTop: 7,
    overflow: 'hidden',
  },

  scoreFill: {
    height: 6,
    backgroundColor: '#159447',
    borderRadius: 10,
  },

  successText: {
    color: '#159447',
    marginTop: 10,
    textAlign: 'center',
  },

  errorText: {
    color: '#D93025',
    marginTop: 12,
    textAlign: 'center',
  },

  infoCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginTop: 25,
  },

  infoTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#222222',
  },

  infoText: {
    color: '#555555',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 8,
  },
});
