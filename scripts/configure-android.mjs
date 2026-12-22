import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.cwd();
const androidResDir = path.join(root, 'android/app/src/main/res');
const manifestPath = path.join(root, 'android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(androidResDir)) {
  console.log('Android platform directory not present yet; skipping Android customization.');
  process.exit(0);
}

// Re-use generator helper from generate-assets.mjs via dynamic import if available
const { renderVectorMasterIconRgba } = await import('./generate-assets.mjs').catch(() => ({ renderVectorMasterIconRgba: null }));

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const l = Buffer.alloc(4);
  l.writeUInt32BE(data.length, 0);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([l, t, data, c]);
}

function encodePng(w, h, rgba) {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// 1. Write adaptive launcher mipmaps
if (renderVectorMasterIconRgba) {
  const legacyDrawables = [
    path.join(androidResDir, 'drawable', 'ic_launcher_background.xml'),
    path.join(androidResDir, 'drawable', 'ic_launcher_foreground.xml'),
    path.join(androidResDir, 'drawable-v24', 'ic_launcher_foreground.xml'),
    path.join(androidResDir, 'drawable-anydpi-v24', 'ic_launcher_foreground.xml'),
  ];
  for (const filePath of legacyDrawables) {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  const densities = [
    { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
    { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
    { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
    { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
    { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
  ];

  const brandFull = path.join(root, 'public/icons/icon-512.png');
  const brandFg = path.join(root, 'public/icons/foreground-512.png');
  const uploadedLogo = path.join(root, 'public/assets/aistudio/Vector_Master_Gradient_Icon_c79e809e.png');
  const magickBin = (() => {
    for (const bin of process.platform === 'win32' ? ['magick'] : ['magick', 'convert']) {
      try {
        execFileSync(bin, ['-version'], { stdio: 'ignore' });
        return bin;
      } catch {
        // continue
      }
    }
    return null;
  })();

  const srcFull = fs.existsSync(brandFull) ? brandFull : uploadedLogo;
  const srcFg = fs.existsSync(brandFg) ? brandFg : srcFull;
  let generatedBrandMipmaps = false;

  if (magickBin && fs.existsSync(srcFull)) {
    try {
      for (const d of densities) {
        const outDir = path.join(androidResDir, d.dir);
        fs.mkdirSync(outDir, { recursive: true });
        execFileSync(magickBin, [srcFull, '-resize', `${d.size}x${d.size}`, '-strip', path.join(outDir, 'ic_launcher.png')]);
        execFileSync(magickBin, [srcFull, '-resize', `${d.size}x${d.size}`, '-strip', path.join(outDir, 'ic_launcher_round.png')]);
        execFileSync(magickBin, [srcFg, '-resize', `${d.fgSize}x${d.fgSize}`, '-strip', path.join(outDir, 'ic_launcher_foreground.png')]);
      }
      generatedBrandMipmaps = true;
    } catch {
      generatedBrandMipmaps = false;
    }
  }

  if (!generatedBrandMipmaps) {
    for (const d of densities) {
      const outDir = path.join(androidResDir, d.dir);
      fs.mkdirSync(outDir, { recursive: true });
      const fullPng = encodePng(d.size, d.size, renderVectorMasterIconRgba(d.size, false));
      const fgPng = encodePng(d.fgSize, d.fgSize, renderVectorMasterIconRgba(d.fgSize, true));
      fs.writeFileSync(path.join(outDir, 'ic_launcher.png'), fullPng);
      fs.writeFileSync(path.join(outDir, 'ic_launcher_round.png'), fullPng);
      fs.writeFileSync(path.join(outDir, 'ic_launcher_foreground.png'), fgPng);
    }
  }

  const anyDpiDir = path.join(androidResDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/ic_launcher_background"/>
  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml);
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml);

  const valuesDir = path.join(androidResDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  for (const entry of fs.readdirSync(valuesDir)) {
    if (entry.endsWith('.xml') && entry !== 'ic_launcher_background.xml') {
      const xmlPath = path.join(valuesDir, entry);
      const xmlText = fs.readFileSync(xmlPath, 'utf8');
      if (xmlText.includes('name="ic_launcher_background"')) {
        const cleaned = xmlText.replace(/\s*<color\s+name="ic_launcher_background">[^<]*<\/color>/g, '');
        fs.writeFileSync(xmlPath, cleaned);
      }
    }
  }
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">#090D52</color>\n</resources>\n`
  );
  console.log('Configured Android adaptive launcher icons.');
}

// 2. Inject .vmp file association intent-filter & storage permissions into AndroidManifest.xml
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  let manifestChanged = false;

  if (!manifest.includes('pathPattern=".*\\\\.vmp"')) {
    const vmpIntentFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="file" />
                <data android:scheme="content" />
                <data android:host="*" />
                <data android:mimeType="*/*" />
                <data android:pathPattern=".*\\\\.vmp" />
            </intent-filter>`;
    manifest = manifest.replace('</activity>', `${vmpIntentFilter}\n        </activity>`);
    manifestChanged = true;
    console.log('Added .vmp intent-filter to AndroidManifest.xml');
  }

  if (!manifest.includes('pathPattern=".*\\\\.vmpack"')) {
    const vmpackIntentFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="file" />
                <data android:scheme="content" />
                <data android:host="*" />
                <data android:mimeType="*/*" />
                <data android:pathPattern=".*\\\\.vmpack" />
            </intent-filter>`;
    manifest = manifest.replace('</activity>', `${vmpackIntentFilter}\n        </activity>`);
    manifestChanged = true;
    console.log('Added .vmpack intent-filter to AndroidManifest.xml');
  }

  if (!manifest.includes('pathPattern=".*\\\\.vm"')) {
    const vmIntentFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="file" />
                <data android:scheme="content" />
                <data android:host="*" />
                <data android:mimeType="*/*" />
                <data android:pathPattern=".*\\\\.vm" />
            </intent-filter>`;
    manifest = manifest.replace('</activity>', `${vmIntentFilter}\n        </activity>`);
    manifestChanged = true;
    console.log('Added .vm intent-filter to AndroidManifest.xml');
  }

  if (!manifest.includes('android.permission.WRITE_EXTERNAL_STORAGE')) {
    manifest = manifest.replace(
      '<application',
      `    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n    <application`
    );
    manifestChanged = true;
    console.log('Added legacy WRITE_EXTERNAL_STORAGE (maxSdkVersion 28) permission to AndroidManifest.xml');
  }

  if (manifestChanged) {
    fs.writeFileSync(manifestPath, manifest);
  }
}

// 3. Configure FileProvider cache path for native Android share sheets
const filePathsXmlPath = path.join(androidResDir, 'xml', 'file_paths.xml');
fs.mkdirSync(path.dirname(filePathsXmlPath), { recursive: true });
if (fs.existsSync(filePathsXmlPath)) {
  let fpXml = fs.readFileSync(filePathsXmlPath, 'utf8');
  if (!fpXml.includes('vm_shared_exports')) {
    fpXml = fpXml.replace(
      '</paths>',
      `    <cache-path name="vm_shared_exports" path="vm_exports/" />\n</paths>`
    );
    fs.writeFileSync(filePathsXmlPath, fpXml);
  }
} else {
  fs.writeFileSync(
    filePathsXmlPath,
    `<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n    <cache-path name="vm_shared_exports" path="vm_exports/" />\n    <external-path name="my_images" path="." />\n</paths>\n`
  );
}

// 4. Generate native Android @JavascriptInterface bridge for Downloads/VECTOR MASTER + Share sheet
const javaPkgDir = path.join(root, 'android/app/src/main/java/com/mosaddaq/vectormaster');
if (fs.existsSync(javaPkgDir)) {
  const bridgeJava = `package com.mosaddaq.vectormaster;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.json.JSONArray;
import org.json.JSONObject;

public class VectorMasterStorageBridge {
    private final Activity activity;

    public VectorMasterStorageBridge(Activity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public String saveFile(String fileName, String base64Data, String mimeType, boolean shareAfterSave) {
        JSONObject result = new JSONObject();
        try {
            String safeName = (fileName == null || fileName.trim().isEmpty())
                ? "vector-master-export.bin"
                : fileName.replaceAll("[\\\\\\\\/:*?\\"<>|]", "_");
            String resolvedMime = (mimeType == null || mimeType.trim().isEmpty())
                ? "application/octet-stream"
                : mimeType;
            byte[] bytes = Base64.decode(base64Data != null ? base64Data : "", Base64.DEFAULT);

            String savedLocation = "Downloads/VECTOR MASTER/" + safeName;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = activity.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, resolvedMime);
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/VECTOR MASTER");
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (itemUri == null) {
                    throw new IllegalStateException("Unable to create entry in MediaStore Downloads.");
                }
                try (OutputStream out = resolver.openOutputStream(itemUri)) {
                    if (out == null) {
                        throw new IllegalStateException("Unable to open Downloads output stream.");
                    }
                    out.write(bytes);
                    out.flush();
                }
                ContentValues completed = new ContentValues();
                completed.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(itemUri, completed, null, null);
            } else {
                File downloadsRoot = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                File targetDir = new File(downloadsRoot, "VECTOR MASTER");
                if (!targetDir.exists()) {
                    targetDir.mkdirs();
                }
                File targetFile = new File(targetDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(targetFile)) {
                    fos.write(bytes);
                    fos.flush();
                }
                savedLocation = targetFile.getAbsolutePath();
            }

            boolean shared = false;
            if (shareAfterSave) {
                File shareDir = new File(activity.getCacheDir(), "vm_exports");
                if (!shareDir.exists()) {
                    shareDir.mkdirs();
                }
                File shareFile = new File(shareDir, safeName);
                try (FileOutputStream sfos = new FileOutputStream(shareFile)) {
                    sfos.write(bytes);
                    sfos.flush();
                }
                Uri contentUri = FileProvider.getUriForFile(
                    activity,
                    activity.getPackageName() + ".fileprovider",
                    shareFile
                );
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(resolvedMime);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(shareIntent, "Save or Share " + safeName);
                activity.runOnUiThread(() -> activity.startActivity(chooser));
                shared = true;
            }

            result.put("ok", true);
            result.put("location", savedLocation);
            result.put("shared", shared);
            return result.toString();
        } catch (Exception ex) {
            try {
                result.put("ok", false);
                result.put("error", ex.getMessage() != null ? ex.getMessage() : "Android save failed");
            } catch (Exception ignored) {
                // ignore
            }
            return result.toString();
        }
    }

    private File resolveRecoveryFile(String logicalPath) throws Exception {
        File root = new File(activity.getFilesDir(), "recovery/sessions").getCanonicalFile();
        if (!root.exists()) root.mkdirs();
        String rel = logicalPath == null ? "" : logicalPath.replace("\\\\", "/").replaceFirst("^.*recovery/sessions/?", "");
        File resolved = new File(root, rel).getCanonicalFile();
        String rootPath = root.getPath();
        if (!resolved.getPath().equals(rootPath) && !resolved.getPath().startsWith(rootPath + File.separator)) {
            throw new SecurityException("Recovery path traversal rejected");
        }
        return resolved;
    }

    private void deleteRecursive(File target) {
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        target.delete();
    }

    @JavascriptInterface
    public boolean recoveryEnsureDir(String dirPath) {
        try {
            File dir = resolveRecoveryFile(dirPath);
            return dir.exists() || dir.mkdirs();
        } catch (Exception ex) {
            return false;
        }
    }

    @JavascriptInterface
    public String recoveryWriteTemp(String targetPath, String content, boolean isBase64) {
        try {
            File target = resolveRecoveryFile(targetPath);
            File parent = target.getParentFile();
            if (parent != null && !parent.exists()) parent.mkdirs();
            String tempName = target.getName() + "." + System.currentTimeMillis() + ".tmp";
            File temp = new File(parent, tempName);
            byte[] bytes = isBase64
                ? Base64.decode(content != null ? content : "", Base64.DEFAULT)
                : (content != null ? content : "").getBytes(StandardCharsets.UTF_8);
            try (FileOutputStream fos = new FileOutputStream(temp)) {
                fos.write(bytes);
                fos.getFD().sync();
            }
            return temp.getAbsolutePath();
        } catch (Exception ex) {
            return "";
        }
    }

    @JavascriptInterface
    public String recoverySha256(String filePath) {
        try {
            File f = resolveRecoveryFile(filePath);
            if (!f.exists()) return "";
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (FileInputStream fis = new FileInputStream(f)) {
                byte[] buf = new byte[8192];
                int read;
                while ((read = fis.read(buf)) != -1) digest.update(buf, 0, read);
            }
            byte[] hash = digest.digest();
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception ex) {
            return "";
        }
    }

    @JavascriptInterface
    public boolean recoveryAtomicRename(String tempPath, String targetPath) {
        try {
            File tmp = new File(tempPath).getCanonicalFile();
            File root = new File(activity.getFilesDir(), "recovery/sessions").getCanonicalFile();
            if (!tmp.getPath().startsWith(root.getPath() + File.separator)) return false;
            File target = resolveRecoveryFile(targetPath);
            if (target.exists()) target.delete();
            return tmp.renameTo(target);
        } catch (Exception ex) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean recoveryAppendLine(String filePath, String line) {
        try {
            File f = resolveRecoveryFile(filePath);
            File parent = f.getParentFile();
            if (parent != null && !parent.exists()) parent.mkdirs();
            try (FileOutputStream fos = new FileOutputStream(f, true)) {
                fos.write(((line != null ? line : "") + "\\n").getBytes(StandardCharsets.UTF_8));
                fos.flush();
            }
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    @JavascriptInterface
    public String recoveryReadText(String filePath) {
        try {
            File f = resolveRecoveryFile(filePath);
            if (!f.exists()) return null;
            byte[] buf = new byte[(int) f.length()];
            try (FileInputStream fis = new FileInputStream(f)) {
                int offset = 0;
                while (offset < buf.length) {
                    int n = fis.read(buf, offset, buf.length - offset);
                    if (n < 0) break;
                    offset += n;
                }
            }
            return new String(buf, StandardCharsets.UTF_8);
        } catch (Exception ex) {
            return null;
        }
    }

    @JavascriptInterface
    public boolean recoveryExists(String filePath) {
        try {
            return resolveRecoveryFile(filePath).exists();
        } catch (Exception ex) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean recoveryRemoveFile(String filePath) {
        try {
            File f = resolveRecoveryFile(filePath);
            return !f.exists() || f.delete();
        } catch (Exception ex) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean recoveryRemoveDir(String dirPath) {
        try {
            File d = resolveRecoveryFile(dirPath);
            if (d.exists()) deleteRecursive(d);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    @JavascriptInterface
    public String recoveryListSessions() {
        JSONArray arr = new JSONArray();
        try {
            File root = new File(activity.getFilesDir(), "recovery/sessions");
            if (root.exists() && root.isDirectory()) {
                File[] dirs = root.listFiles();
                if (dirs != null) {
                    for (File d : dirs) {
                        if (d.isDirectory()) arr.put(d.getName());
                    }
                }
            }
        } catch (Exception ignored) {
            // return empty array
        }
        return arr.toString();
    }
}
`;
  fs.writeFileSync(path.join(javaPkgDir, 'VectorMasterStorageBridge.java'), bridgeJava);
  console.log('Generated VectorMasterStorageBridge.java');

  const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
  if (fs.existsSync(mainActivityPath)) {
    let mainJava = fs.readFileSync(mainActivityPath, 'utf8');
    if (!mainJava.includes('VectorMasterAndroid')) {
      if (!mainJava.includes('import android.os.Bundle;')) {
        mainJava = mainJava.replace(
          'import com.getcapacitor.BridgeActivity;',
          'import android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;'
        );
      }
      if (mainJava.includes('public void onCreate(Bundle savedInstanceState)')) {
        mainJava = mainJava.replace(
          'super.onCreate(savedInstanceState);',
          'super.onCreate(savedInstanceState);\n        if (this.bridge != null && this.bridge.getWebView() != null) {\n            this.bridge.getWebView().addJavascriptInterface(new VectorMasterStorageBridge(this), "VectorMasterAndroid");\n        }'
        );
      } else {
        mainJava = mainJava.replace(
          /public class MainActivity extends BridgeActivity\s*\{/,
          `public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        if (this.bridge != null && this.bridge.getWebView() != null) {\n            this.bridge.getWebView().addJavascriptInterface(new VectorMasterStorageBridge(this), "VectorMasterAndroid");\n        }\n    }`
        );
      }
      fs.writeFileSync(mainActivityPath, mainJava);
      console.log('Registered VectorMasterAndroid JavascriptInterface in MainActivity.java');
    }
  }
}

