/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Modality, GenerateContentResponse } from '@google/genai';

// --- DOM Element Selection ---
const uploadSection = document.getElementById('upload-section') as HTMLDivElement;
const editingArea = document.getElementById('editing-area') as HTMLDivElement;
const imageUploadInput = document.getElementById('image-upload') as HTMLInputElement;
const originalImage = document.getElementById('original-image') as HTMLImageElement;
const resultImage = document.getElementById('result-image') as HTMLImageElement;
const resultPlaceholder = document.getElementById('result-placeholder') as HTMLParagraphElement;
const promptInput = document.getElementById('prompt-input') as HTMLTextAreaElement;
const applyPromptBtn = document.getElementById('apply-prompt-btn') as HTMLButtonElement;
const enhanceBtn = document.getElementById('enhance-btn') as HTMLButtonElement;
const resetBtn = document.getElementById('reset-btn') as HTMLButtonElement;
const loader = document.getElementById('loader') as HTMLDivElement;
const errorMessage = document.getElementById('error-message') as HTMLDivElement;

// --- Application State ---
let originalImageBase64: string | null = null;
let originalMimeType: string | null = null;

// --- Gemini API Initialization ---
// ÖNEMLİ: Bu API anahtarı sadece yerel test için doğrudan koda eklenmiştir.
// Projenizi internete yüklerken (deploy ederken) bu anahtarı buradan kaldırıp
// güvenli bir şekilde ortam değişkenleri (environment variables) ile yönetmelisiniz.
const API_KEY = "AIzaSyClNy2OYU9EfmdzL5KKpj8PbCLHjuNkUbs";

let ai: GoogleGenAI;
try {
  ai = new GoogleGenAI({ apiKey: API_KEY });
} catch (error) {
    console.error("API Anahtarı başlatılamadı.", error);
    showError("Uygulama başlatılamadı. Lütfen API anahtarınızı kontrol edin.");
}

// --- UI State Management ---

/**
 * Disables or enables all interactive controls.
 * @param {boolean} disabled - Whether to disable the controls.
 */
function setControlsDisabled(disabled: boolean) {
    applyPromptBtn.disabled = disabled;
    enhanceBtn.disabled = disabled;
    resetBtn.disabled = disabled;
    promptInput.disabled = disabled;
}

function showLoader(isLoading: boolean) {
  loader.style.display = isLoading ? 'block' : 'none';
  setControlsDisabled(isLoading);

  if (isLoading) {
    resultImage.style.opacity = '0.5';
    resultPlaceholder.textContent = 'Yapay zeka görüntünüzü işliyor... Lütfen bekleyin.';
    resultPlaceholder.style.display = 'block';
  } else {
    resultImage.style.opacity = '1';
    resultPlaceholder.textContent = 'Düzenleme sonuçları burada görünecek.';
  }
}

function showError(message: string) {
  errorMessage.textContent = `Hata: ${message}`;
  errorMessage.style.display = 'block';
}

function hideError() {
  errorMessage.style.display = 'none';
}

function resetUI() {
  uploadSection.style.display = 'block';
  editingArea.style.display = 'none';
  originalImageBase64 = null;
  originalMimeType = null;
  imageUploadInput.value = '';
  originalImage.src = '';
  resultImage.removeAttribute('src');
  resultPlaceholder.textContent = 'Düzenleme sonuçları burada görünecek.';
  resultPlaceholder.style.display = 'block';
  promptInput.value = '';
  hideError();
  setControlsDisabled(false);
}

// --- Core Functionality ---

/**
 * Handles the user selecting an image file.
 */
function handleImageUpload(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];

  if (file && file.type.startsWith('image/')) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64WithPrefix = e.target?.result as string;
      originalImage.src = base64WithPrefix;
      
      // Store the base64 string without the data URL prefix
      originalImageBase64 = base64WithPrefix.split(',')[1];
      originalMimeType = file.type;

      // Switch to the editing view
      uploadSection.style.display = 'none';
      editingArea.style.display = 'flex';
      resultImage.removeAttribute('src');
      resultPlaceholder.style.display = 'block';
      hideError();
    };
    reader.onerror = () => {
        showError("Dosya okunurken bir hata oluştu.");
    };
    reader.readAsDataURL(file);
  } else {
    showError("Lütfen geçerli bir resim dosyası seçin.");
  }
}

/**
 * Calls the Gemini API to edit the image based on a text prompt.
 */
async function editImage(prompt: string) {
  if (!originalImageBase64 || !originalMimeType) {
    showError("Lütfen önce bir görüntü yükleyin.");
    return;
  }
  if (!prompt.trim()) {
      showError("Lütfen bir düzenleme komutu girin.");
      return;
  }

  showLoader(true);
  hideError();

  try {
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: {
        parts: [
          {
            inlineData: {
              data: originalImageBase64,
              mimeType: originalMimeType,
            },
          },
          {
            text: prompt,
          },
        ],
      },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });
    
    // Find and display the resulting image
    const imagePart = response.candidates?.[0]?.content?.parts?.find(part => part.inlineData);

    if (imagePart && imagePart.inlineData) {
      const resultBase64 = imagePart.inlineData.data;
      const resultMimeType = imagePart.inlineData.mimeType;
      resultImage.src = `data:${resultMimeType};base64,${resultBase64}`;
      resultPlaceholder.style.display = 'none';
    } else {
      // Check for text response which might contain an explanation for failure
      const textPart = response.candidates?.[0]?.content?.parts?.find(part => part.text);
      const explanation = textPart?.text || "Görüntü oluşturulamadı. Model güvenlik politikaları nedeniyle isteği reddetmiş olabilir. Lütfen isteminizi değiştirip tekrar deneyin.";
      showError(explanation);
      resultImage.removeAttribute('src'); // Clear previous result if any
      resultPlaceholder.style.display = 'block';
    }
  } catch (error: unknown) {
    console.error("API Hatası:", error);
    let detailedMessage = "Bilinmeyen bir hata oluştu. Lütfen tarayıcı konsolunu kontrol edin.";

    if (error instanceof Error) {
        if (error.message.includes('API key not valid')) {
            detailedMessage = "API anahtarınız geçersiz. Lütfen anahtarınızı kontrol edin.";
        } else if (error.message.includes('permission denied') || error.message.includes('403')) {
            detailedMessage = "İzin reddedildi. Google Cloud projenizde 'Generative Language API'nin etkinleştirildiğinden ve faturalandırmanın aktif olduğundan emin olun.";
        } else if (error.message.includes('400')) {
             detailedMessage = "Geçersiz istek. Yüklenen resim veya komut model tarafından işlenemedi. Farklı bir resim veya komutla deneyin.";
        } else {
            detailedMessage = error.message;
        }
    }
    
    showError(`API çağrısı başarısız oldu: ${detailedMessage}`);
  } finally {
    showLoader(false);
  }
}

// --- Event Listeners ---
imageUploadInput.addEventListener('change', handleImageUpload);

applyPromptBtn.addEventListener('click', () => {
  editImage(promptInput.value);
});

enhanceBtn.addEventListener('click', () => {
  editImage("Enhance this image: improve lighting, increase sharpness, and make the colors more vibrant and professional. Do not add or remove any objects.");
});

resetBtn.addEventListener('click', resetUI);

// Initial setup
document.addEventListener('DOMContentLoaded', resetUI);