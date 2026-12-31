/** Public entry point for THE THIRD KNOCK theatre render module (Contract v1: le-peletier/1).
 *  Exports createTheatre(quality): Theatre. Zero cameras, lights, sky, or renderer inside root. */
import { Group, type BufferGeometry } from 'three';
import { EMPTY_VIEW, type CreateTheatre, type Quality, type Theatre, type View } from '../contracts/index';
import { createMaterialBank, disposeMaterials } from './materials';
import { buildHeroBox } from './heroBox';
import { buildAuditorium } from './auditorium';
import { buildProscenium } from './proscenium';
import { buildStage } from './stage';
import { buildRoofAndLamp } from './roofAndLamp';
import { applyTheatreView, buildEraProps, type TheatreState } from './eras';
import { buildVignettes } from './vignettes';
import { buildDestruction } from './destruction';

export const createTheatre: CreateTheatre = (quality: Quality): Theatre => {
  const root = new Group();
  root.name = 'theatre_root';

  const materials = createMaterialBank(quality);
  const heroBox = buildHeroBox(materials, quality);
  const auditorium = buildAuditorium(materials, quality);
  const proscenium = buildProscenium(materials, quality);
  const stage = buildStage(materials, quality);
  const roofAndLamp = buildRoofAndLamp(materials, quality);
  const eraProps = buildEraProps(materials, quality);
  const vignettes = buildVignettes(materials, quality);
  const destruction = buildDestruction(materials, quality);

  root.add(
    heroBox.group,
    auditorium.group,
    proscenium.group,
    stage.group,
    roofAndLamp.roofGroup,
    roofAndLamp.lampGroup,
    eraProps.group,
    vignettes.group,
    destruction.debrisGroup,
    destruction.ruinRemnantsGroup,
  );

  const state: TheatreState = {
    materials,
    heroBox,
    auditorium,
    proscenium,
    stage,
    roofAndLamp,
    eraProps,
    vignettes,
    destruction,
  };

  const allGeometries: BufferGeometry[] = [
    ...heroBox.geometries,
    ...auditorium.geometries,
    ...proscenium.geometries,
    ...stage.geometries,
    ...roofAndLamp.geometries,
    ...eraProps.geometries,
    ...vignettes.geometries,
    ...destruction.geometries,
  ];

  // Apply initial contract baseline state immediately.
  applyTheatreView(state, EMPTY_VIEW);
  root.updateMatrixWorld(true);

  let disposed = false;

  const apply = (view: Readonly<View>): void => {
    if (disposed) return;
    applyTheatreView(state, view);
    root.updateMatrixWorld(true);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    const seen = new Set<BufferGeometry>();
    for (let i = 0; i < allGeometries.length; i++) {
      const geo = allGeometries[i];
      if (!seen.has(geo)) {
        seen.add(geo);
        geo.dispose();
      }
    }
    disposeMaterials(materials);
  };

  return { root, apply, dispose };
};
