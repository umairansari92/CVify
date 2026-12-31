import React from "react";
import { View, Svg, Path, StyleSheet } from "@react-pdf/renderer";
import { WATERMARK_PATHS, WATERMARK_VIEWBOX_SIZE } from "./watermarkAsset";

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    zIndex: -10, // Places watermark behind all content
  },
});

/**
 * Renders the diagonal CVify branding watermark exclusively as pre-outlined
 * vector SVG paths so it never enters the selectable or extractable PDF text layer.
 */
const BrandingWatermark = () => {
  return (
    <View style={styles.container} fixed>
      <Svg
        width={WATERMARK_VIEWBOX_SIZE}
        height={WATERMARK_VIEWBOX_SIZE}
        viewBox={`0 0 ${WATERMARK_VIEWBOX_SIZE} ${WATERMARK_VIEWBOX_SIZE}`}
      >
        {WATERMARK_PATHS.map((d, index) => (
          <Path key={index} d={d} fill="#000000" fillOpacity={0.08} />
        ))}
      </Svg>
    </View>
  );
};

export default BrandingWatermark;
