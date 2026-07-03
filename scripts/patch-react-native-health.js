/**
 * react-native-health still declares `s.dependency 'React'`, which breaks
 * CocoaPods on React Native 0.71+ (Expo SDK 54 uses prebuilt React-Core).
 */
const fs = require('fs');
const path = require('path');

const podspecPath = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-health',
  'RNAppleHealthKit.podspec'
);

if (!fs.existsSync(podspecPath)) {
  process.exit(0);
}

const marker = "s.dependency 'React-Core'";
let content = fs.readFileSync(podspecPath, 'utf8');

if (content.includes(marker)) {
  process.exit(0);
}

content = content.replace("s.ios.deployment_target = '9.0'", "s.ios.deployment_target = '15.1'");

content = content.replace(
  "  s.dependency 'React'\n",
  [
    '  if respond_to?(:install_modules_dependencies, true)',
    '    install_modules_dependencies(s)',
    '  else',
    "    s.dependency 'React-Core'",
    '  end',
    '',
  ].join('\n')
);

fs.writeFileSync(podspecPath, content);
console.log('[postinstall] Patched RNAppleHealthKit.podspec for React Native 0.81');
