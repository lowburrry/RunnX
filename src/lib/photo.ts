import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

const SIZE = 320;

/**
 * Lets the runner pick a picture and returns it as a small square JPEG data
 * URI, or null if they changed their mind. Drawing it again drops everything
 * the camera stored with it, such as where it was taken.
 */
export async function pickPhoto(): Promise<string | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (picked.canceled) return null;
  const { uri } = picked.assets[0];
  const { width, height } = await ImageManipulator.manipulate(uri).renderAsync();
  const side = Math.min(width, height);
  const image = await ImageManipulator.manipulate(uri)
    // A little above the middle: that's where faces are in upright photos.
    .crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 3), width: side, height: side })
    .resize({ width: SIZE, height: SIZE })
    .renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!base64) throw new Error('No image');
  return `data:image/jpeg;base64,${base64.slice(base64.indexOf(',') + 1)}`;
}
