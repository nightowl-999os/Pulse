import { Image } from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import * as MediaLibrary from 'expo-media-library';

const jpeg = { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG };

function sizeOf(uri) {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

export async function rotatePhoto(uri) {
  const result = await ImageManipulator.manipulateAsync(uri, [{ rotate: 90 }], jpeg);
  return result.uri;
}

export async function cropPhoto(uri, crop) {
  const box = {
    originX: Math.max(0, Math.round(crop.originX)),
    originY: Math.max(0, Math.round(crop.originY)),
    width: Math.max(1, Math.round(crop.width)),
    height: Math.max(1, Math.round(crop.height)),
  };
  const result = await ImageManipulator.manipulateAsync(uri, [{ crop: box }], jpeg);
  return result.uri;
}

// HD keeps the photo as it is. Otherwise the long side is at most 1600px.
export async function prepareForSend(uri, { hd = false } = {}) {
  if (hd) return { uri, mimeType: 'image/jpeg' };
  let width = 0;
  let height = 0;
  try {
    const size = await sizeOf(uri);
    width = size.width;
    height = size.height;
  } catch {}
  const actions = [];
  const long = Math.max(width, height);
  if (long > 1600) {
    actions.push(width >= height ? { resize: { width: 1600 } } : { resize: { height: 1600 } });
  }
  const result = await ImageManipulator.manipulateAsync(uri, actions, { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG });
  return { uri: result.uri, mimeType: 'image/jpeg' };
}

export async function saveToGallery(uri) {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) {
    const err = new Error('Allow photo access to save pictures.');
    err.code = 'permission';
    throw err;
  }
  await MediaLibrary.saveToLibraryAsync(uri);
}
