import React from "react";
import { View, Svg, Path, StyleSheet } from "@react-pdf/renderer";
import {
  FOOTER_PATH,
  FOOTER_VIEWBOX_WIDTH,
  FOOTER_VIEWBOX_HEIGHT,
} from "./watermarkAsset";

const styles = StyleSheet.create({
  footer: {
    position: "absolute",
    bottom: 28,
    left: 40,
    right: 38,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: "#E4E4E7",
    alignItems: "flex-end",
  },
});

/**
 * Renders the bottom CVify attribution footer as pre-outlined vector SVG paths
 * so no promotional text or URLs enter the extractable PDF text layer for ATS parsers.
 */
const BrandingFooter = () => {
  return (
    <View style={styles.footer}>
      <Svg
        width={FOOTER_VIEWBOX_WIDTH}
        height={FOOTER_VIEWBOX_HEIGHT}
        viewBox={`0 0 ${FOOTER_VIEWBOX_WIDTH} ${FOOTER_VIEWBOX_HEIGHT}`}
      >
        <Path d={FOOTER_PATH} fill="#A1A1AA" />
      </Svg>
    </View>
  );
};

export default BrandingFooter;
