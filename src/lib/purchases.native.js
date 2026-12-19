// Google Play billing (through RevenueCat). Needs a build that includes react-native-purchases.
let Purchases = null;
try {
  Purchases = require('react-native-purchases').default;
} catch {
  Purchases = null;
}
export default Purchases;
