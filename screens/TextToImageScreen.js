
import React, { useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from 'react-native';

import {
  models,
  useTextToImage,
} from 'react-native-executorch';

import {
  Canvas,
  Image as SkiaImage,
  Skia,
  AlphaType,
  ColorType,
} from '@shopify/react-native-skia';

// SDXS 512 DreamShaper model
const TEXT_TO_IMAGE_MODEL =
  models.textToImage.SDXS_512_DREAMSHAPER.DEFAULT;

// Convert generated RGBA ImageBuffer into a Skia image.
function createSkiaImage(imageBuffer) {
  if (
    !imageBuffer?.data ||
    !imageBuffer.width ||
    !imageBuffer.height
  ) {
    throw new Error('Invalid generated image buffer.');
  }

  const data =
    imageBuffer.data instanceof Uint8Array
      ? imageBuffer.data
      : new Uint8Array(imageBuffer.data);

  const expectedLength =
    imageBuffer.width * imageBuffer.height * 4;

  if (data.length !== expectedLength) {
    throw new Error(
      `Image data mismatch. Expected ${expectedLength} bytes, received ${data.length}.`
    );
  }

  const skiaData = Skia.Data.fromBytes(data);

  const image = Skia.Image.MakeImage(
    {
      width: imageBuffer.width,
      height: imageBuffer.height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    },
    skiaData,
    imageBuffer.width * 4
  );

  if (!image) {
    throw new Error('Failed to create Skia image.');
  }

  return image;
}

const SUGGESTIONS = [
  'A beautiful mountain landscape at sunrise, photorealistic',
  'A futuristic city with flying cars, cinematic lighting',
  'A cute golden retriever puppy sitting in a flower garden',
  'A magical castle floating above the clouds, fantasy art',
  'An astronaut exploring an alien planet, science fiction',
  'A peaceful Japanese garden with a wooden bridge',
];

export default function TextToImageScreen() {
  const generator = useTextToImage(TEXT_TO_IMAGE_MODEL);

  const [prompt, setPrompt] = useState('');

  const [generatedImage, setGeneratedImage] = useState(null);

  const [isGenerating, setIsGenerating] = useState(false);

  const [generationTime, setGenerationTime] = useState(null);

  const [errorMessage, setErrorMessage] = useState('');

  const [usedPrompt, setUsedPrompt] = useState('');

  const [seedText, setSeedText] = useState('');

  const [showSeed, setShowSeed] = useState(false);

  const progress = Math.round(
    generator.downloadProgress || 0
  );

  // Generate image from text prompt.
  const generateImage = async () => {
    const cleanPrompt = prompt.trim();

    if (!cleanPrompt) {
      setErrorMessage('Please enter an image description.');
      return;
    }

    if (!generator.isReady || !generator.generate) {
      setErrorMessage('Text-to-image model is not ready.');
      return;
    }

    let seed;

    if (seedText.trim()) {
      seed = Number(seedText);

      if (
        !Number.isInteger(seed) ||
        seed < 0
      ) {
        setErrorMessage(
          'Seed must be a non-negative integer.'
        );
        return;
      }
    }

    try {
      setIsGenerating(true);
      setErrorMessage('');
      setGeneratedImage(null);
      setGenerationTime(null);

      const startTime = Date.now();

      // With a seed, generation is deterministic.
      // Without a seed, a fresh random variation is generated.
      const result =
        seed === undefined
          ? await generator.generate(cleanPrompt)
          : await generator.generate(cleanPrompt, seed);

      const elapsed = Date.now() - startTime;

      console.log('Text-to-image output:', {
        width: result.width,
        height: result.height,
        format: result.format,
        dataType: result.data?.constructor?.name,
        dataLength: result.data?.length,
      });

      const skiaImage = createSkiaImage(result);

      setGeneratedImage(skiaImage);
      setGenerationTime(elapsed);
      setUsedPrompt(cleanPrompt);

    } catch (error) {
      console.log('Image generation error:', error);

      setErrorMessage(
        error.message || 'Image generation failed.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const selectSuggestion = suggestion => {
    setPrompt(suggestion);
    setErrorMessage('');
  };

  const clearResult = () => {
    setGeneratedImage(null);
    setGenerationTime(null);
    setUsedPrompt('');
    setErrorMessage('');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>
        Text to Image
      </Text>

      <Text style={styles.subtitle}>
        Describe an image and let AI generate it on your device.
      </Text>

      {/* Model status */}
      <View style={styles.modelCard}>
        <Text style={styles.cardTitle}>
          SDXS 512 DreamShaper
        </Text>

        {generator.isReady ? (
          <>
            <Text style={styles.readyText}>
              Model Ready
            </Text>

            <Text style={styles.smallText}>
              Ready to generate 512 × 512 images.
            </Text>
          </>
        ) : (
          <>
            <ActivityIndicator
              size="small"
              color="#007AFF"
            />

            <Text style={styles.modelText}>
              Downloading / loading model...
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

        {generator.error && (
          <Text style={styles.errorText}>
            Model error: {String(generator.error)}
          </Text>
        )}
      </View>

      {/* Prompt input */}
      <View style={styles.promptCard}>
        <Text style={styles.sectionTitle}>
          Describe Your Image
        </Text>

        <TextInput
          style={styles.promptInput}
          placeholder="Example: A beautiful mountain lake at sunrise, surrounded by snowy mountains..."
          placeholderTextColor="#888888"
          value={prompt}
          onChangeText={setPrompt}
          multiline
          textAlignVertical="top"
        />

        <Text style={styles.characterCount}>
          {prompt.length} characters
        </Text>

        {/* Seed option */}
        <TouchableOpacity
          style={styles.seedToggle}
          onPress={() => setShowSeed(!showSeed)}
        >
          <Text style={styles.seedToggleText}>
            {showSeed ? '− Hide seed option' : '+ Advanced: Set seed'}
          </Text>
        </TouchableOpacity>

        {showSeed && (
          <View style={styles.seedContainer}>
            <Text style={styles.smallText}>
              Optional integer seed. Reusing the same prompt and seed
              reproduces the same result.
            </Text>

            <TextInput
              style={styles.seedInput}
              placeholder="Example: 42"
              placeholderTextColor="#888888"
              keyboardType="number-pad"
              value={seedText}
              onChangeText={setSeedText}
            />

            <TouchableOpacity
              onPress={() => setSeedText('')}
            >
              <Text style={styles.clearSeed}>
                Clear seed (random variation)
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.generateButton,
            (!generator.isReady ||
              isGenerating ||
              !prompt.trim()) && styles.disabledButton,
          ]}
          disabled={
            !generator.isReady ||
            isGenerating ||
            !prompt.trim()
          }
          onPress={generateImage}
        >
          {isGenerating ? (
            <>
              <ActivityIndicator color="#FFFFFF" />

              <Text style={styles.buttonText}>
                Generating Image...
              </Text>
            </>
          ) : (
            <Text style={styles.buttonText}>
              Generate Image
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Prompt suggestions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Try These Prompts
        </Text>

        {SUGGESTIONS.map((suggestion, index) => (
          <TouchableOpacity
            key={index}
            style={styles.suggestion}
            onPress={() => selectSuggestion(suggestion)}
          >
            <Text style={styles.suggestionText}>
              {suggestion}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Generating status */}
      {isGenerating && (
        <View style={styles.loadingCard}>
          <ActivityIndicator
            size="large"
            color="#007AFF"
          />

          <Text style={styles.loadingTitle}>
            Creating your image
          </Text>

          <Text style={styles.smallText}>
            The SDXS model is generating the image locally.
            Please wait.
          </Text>
        </View>
      )}

      {/* Generated image */}
      {generatedImage && (
        <View style={styles.resultSection}>
          <Text style={styles.sectionTitle}>
            Generated Image
          </Text>

          <View style={styles.imageContainer}>
            <Canvas
              style={{
                width: 320,
                height: 320,
              }}
            >
              <SkiaImage
                image={generatedImage}
                x={0}
                y={0}
                width={320}
                height={320}
                fit="contain"
              />
            </Canvas>
          </View>

          <View style={styles.resultCard}>
            <Text style={styles.resultTitle}>
              Generation Completed
            </Text>

            <Text style={styles.smallText}>
              Resolution: {generatedImage.width()} × {generatedImage.height()}
            </Text>

            {generationTime !== null && (
              <Text style={styles.smallText}>
                Generation time: {(generationTime / 1000).toFixed(2)} seconds
              </Text>
            )}

            <Text style={styles.resultPromptTitle}>
              Used Prompt
            </Text>

            <Text style={styles.smallText}>
              {usedPrompt}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={clearResult}
          >
            <Text style={styles.secondaryButtonText}>
              Clear Generated Image
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Error */}
      {!!errorMessage && (
        <Text style={styles.errorText}>
          {errorMessage}
        </Text>
      )}

      {/* Information */}
      <View style={styles.infoCard}>
        <Text style={styles.cardTitle}>
          How Text-to-Image Works
        </Text>

        <Text style={styles.infoText}>
          1. You enter a natural-language description.
        </Text>

        <Text style={styles.infoText}>
          2. The model's CLIP tokenizer and text encoder process
          the prompt.
        </Text>

        <Text style={styles.infoText}>
          3. The SDXS diffusion pipeline generates a latent image.
        </Text>

        <Text style={styles.infoText}>
          4. The decoder converts the latent representation into
          a 512 × 512 RGBA image.
        </Text>

        <Text style={styles.infoText}>
          5. Skia displays the generated pixel data.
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
  },

  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#171717',
    textAlign: 'center',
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
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    alignItems: 'center',
  },

  cardTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#222222',
    marginBottom: 12,
  },

  readyText: {
    color: '#159447',
    fontSize: 15,
    fontWeight: 'bold',
  },

  modelText: {
    color: '#444444',
    marginTop: 10,
  },

  progressText: {
    color: '#007AFF',
    fontWeight: 'bold',
    marginTop: 8,
  },

  progressBackground: {
    height: 7,
    width: '100%',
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

  promptCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#222222',
    marginBottom: 12,
  },

  promptInput: {
    minHeight: 120,
    backgroundColor: '#F1F2F5',
    borderRadius: 10,
    padding: 14,
    fontSize: 14,
    color: '#222222',
    lineHeight: 21,
  },

  characterCount: {
    textAlign: 'right',
    fontSize: 11,
    color: '#888888',
    marginTop: 7,
  },

  seedToggle: {
    paddingVertical: 12,
  },

  seedToggleText: {
    color: '#007AFF',
    fontWeight: 'bold',
    fontSize: 13,
  },

  seedContainer: {
    backgroundColor: '#F6F7F9',
    padding: 12,
    borderRadius: 9,
    marginBottom: 12,
  },

  seedInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 12,
    marginTop: 10,
    color: '#222222',
  },

  clearSeed: {
    color: '#007AFF',
    marginTop: 10,
    fontSize: 12,
  },

  generateButton: {
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    flexDirection: 'row',
    gap: 10,
  },

  disabledButton: {
    opacity: 0.4,
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },

  section: {
    marginTop: 25,
  },

  suggestion: {
    backgroundColor: '#FFFFFF',
    padding: 13,
    borderRadius: 9,
    marginBottom: 9,
  },

  suggestionText: {
    color: '#333333',
    fontSize: 13,
    lineHeight: 19,
  },

  loadingCard: {
    backgroundColor: '#FFFFFF',
    padding: 25,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 25,
  },

  loadingTitle: {
    fontWeight: 'bold',
    fontSize: 17,
    color: '#222222',
    marginTop: 15,
    marginBottom: 8,
  },

  resultSection: {
    marginTop: 25,
    alignItems: 'center',
  },

  imageContainer: {
    backgroundColor: '#FFFFFF',
    padding: 5,
    borderRadius: 12,
    overflow: 'hidden',
  },

  resultCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 10,
    marginTop: 15,
  },

  resultTitle: {
    color: '#159447',
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 8,
  },

  resultPromptTitle: {
    color: '#222222',
    fontWeight: 'bold',
    marginTop: 15,
  },

  smallText: {
    fontSize: 12,
    color: '#777777',
    lineHeight: 19,
    marginTop: 5,
  },

  secondaryButton: {
    borderWidth: 1,
    borderColor: '#007AFF',
    padding: 13,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginTop: 15,
  },

  secondaryButtonText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },

  errorText: {
    color: '#D93025',
    textAlign: 'center',
    marginTop: 15,
  },

  infoCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginTop: 25,
  },

  infoText: {
    fontSize: 13,
    color: '#555555',
    lineHeight: 21,
    marginBottom: 9,
  },
});
