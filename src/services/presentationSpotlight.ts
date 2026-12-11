import { setCellStyleAttributes, FLOW_RATE_COLORS, FlowRate } from './trafficSimulator';

/**
 * Presentation Spotlight Service
 * Dynamically highlights active components on the Draw.io canvas
 * while dimming non-active components to create a cinematic walkthrough.
 */

export function applyPresentationSpotlight(
  xml: string,
  activeNodeIds: string[],
  isOverview: boolean = false
): string {
  if (!xml || xml.length < 50) return xml;

  const activeSet = new Set(activeNodeIds);

  return xml.replace(/<mxCell\b([^>]*)>/g, (fullTag, attrs) => {
    // Only operate on vertex shapes (nodes/tables/rows)
    if (!/\bvertex="1"/.test(attrs)) return fullTag;

    const idMatch = /\bid="([^"]+)"/.exec(attrs);
    const parentMatch = /\bparent="([^"]+)"/.exec(attrs);
    const styleMatch = /\bstyle="([^"]*)"/.exec(attrs);

    if (!styleMatch) return fullTag;

    const cellId = idMatch ? idMatch[1] : '';
    const parentId = parentMatch ? parentMatch[1] : '';
    const originalStyle = styleMatch[1];

    const isCellActive =
      isOverview ||
      activeSet.has(cellId) ||
      (parentId ? activeSet.has(parentId) : false);

    let newStyle = '';
    if (isCellActive) {
      const isChild = parentId && parentId !== '1' && parentId !== '0';
      newStyle = setCellStyleAttributes(originalStyle, {
        opacity: 100,
        strokeWidth: isChild ? null : 4,
        strokeColor: isChild ? null : '#f59e0b',
        shadow: isChild ? null : 1,
      });
    } else {
      newStyle = setCellStyleAttributes(originalStyle, {
        opacity: 20,
        shadow: null,
      });
    }

    return fullTag.replace(`style="${originalStyle}"`, `style="${newStyle}"`);
  });
}

/**
 * Flow-Aware Presentation Spotlight:
 * Spotlights participating nodes AND animates the flow edges connecting them
 * with their configured pulse color (emerald for low, cyan for medium, orange for high),
 * while dimming all non-participating elements!
 */
export function applyPresentationFlowSpotlight(
  xml: string,
  flowNodeIds: string[],
  intensity: FlowRate = 'medium',
  isOverview: boolean = false
): string {
  if (!xml || xml.length < 50) return xml;

  const nodeSet = new Set(flowNodeIds);
  const targetColor = FLOW_RATE_COLORS[intensity] || '#f97316';
  const targetWidth = intensity === 'high' ? 3.5 : intensity === 'low' ? 2.0 : 2.8;

  return xml.replace(/<mxCell\b([^>]*)>/g, (fullTag, attrs) => {
    const isEdge = /\bedge="1"/.test(attrs);
    const isVertex = /\bvertex="1"/.test(attrs);
    if (!isEdge && !isVertex) return fullTag;

    const idMatch = /\bid="([^"]+)"/.exec(attrs);
    const parentMatch = /\bparent="([^"]+)"/.exec(attrs);
    const styleMatch = /\bstyle="([^"]*)"/.exec(attrs);
    const sourceMatch = /\bsource="([^"]+)"/.exec(attrs);
    const targetMatch = /\btarget="([^"]+)"/.exec(attrs);

    if (!styleMatch) return fullTag;

    const cellId = idMatch ? idMatch[1] : '';
    const parentId = parentMatch ? parentMatch[1] : '';
    const originalStyle = styleMatch[1];

    if (isVertex) {
      const isCellActive =
        isOverview ||
        nodeSet.has(cellId) ||
        (parentId ? nodeSet.has(parentId) : false);

      let newStyle = '';
      if (isCellActive) {
        const isChild = parentId && parentId !== '1' && parentId !== '0';
        newStyle = setCellStyleAttributes(originalStyle, {
          opacity: 100,
          strokeWidth: isChild ? null : 4,
          strokeColor: isChild ? null : targetColor,
          shadow: isChild ? null : 1,
        });
      } else {
        newStyle = setCellStyleAttributes(originalStyle, {
          opacity: 20,
          shadow: null,
        });
      }
      return fullTag.replace(`style="${originalStyle}"`, `style="${newStyle}"`);
    }

    if (isEdge) {
      const src = sourceMatch ? sourceMatch[1] : '';
      const tgt = targetMatch ? targetMatch[1] : '';
      const isFlowEdge =
        !isOverview &&
        ((nodeSet.has(src) && nodeSet.has(tgt)) ||
          (flowNodeIds.length <= 2 && (nodeSet.has(src) || nodeSet.has(tgt))));

      let newStyle = '';
      if (isFlowEdge) {
        newStyle = setCellStyleAttributes(originalStyle, {
          flowAnimation: 1,
          strokeColor: targetColor,
          strokeWidth: targetWidth,
          opacity: 100,
        });
      } else {
        newStyle = setCellStyleAttributes(originalStyle, {
          flowAnimation: null,
          opacity: 15,
          strokeColor: '#94a3b8',
          strokeWidth: 1.5,
        });
      }
      return fullTag.replace(`style="${originalStyle}"`, `style="${newStyle}"`);
    }

    return fullTag;
  });
}

export function resetPresentationSpotlight(xml: string): string {
  if (!xml) return xml;
  return xml.replace(/<mxCell\b([^>]*)>/g, (fullTag, attrs) => {
    const isVertex = /\bvertex="1"/.test(attrs);
    const isEdge = /\bedge="1"/.test(attrs);
    if (!isVertex && !isEdge) return fullTag;

    const styleMatch = /\bstyle="([^"]*)"/.exec(attrs);
    if (!styleMatch) return fullTag;

    const originalStyle = styleMatch[1];
    const cleanStyle = setCellStyleAttributes(originalStyle, {
      flowAnimation: null,
      opacity: null,
      strokeWidth: null,
      strokeColor: null,
      shadow: null,
    });

    return fullTag.replace(`style="${originalStyle}"`, `style="${cleanStyle}"`);
  });
}
