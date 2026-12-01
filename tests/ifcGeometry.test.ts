import { describe, expect, it } from 'vitest';

import { parseIfcGeometry } from '../src/import/ifcGeometry';
import { voxeliseMesh } from '../src/import/objVoxelizer';
import { GRID } from '../src/world/constants';
import { MAT } from '../src/world/materials';

const HEADER = `
#1=IFCCARTESIANPOINT((0.,0.,0.));
#2=IFCDIRECTION((0.,0.,1.));
#3=IFCDIRECTION((1.,0.,0.));
#4=IFCAXIS2PLACEMENT3D(#1,#2,#3);
#5=IFCCARTESIANPOINT((0.,0.));
#6=IFCAXIS2PLACEMENT2D(#5,$);
`;

const RECTANGLE = `
#7=IFCRECTANGLEPROFILEDEF(.AREA.,$,#6,2.,1.);
#8=IFCEXTRUDEDAREASOLID(#7,#4,#2,3.);
`;

function bounds(mesh: {
  readonly vertices: readonly (readonly [number, number, number])[];
}): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const vertex of mesh.vertices) {
    minX = Math.min(minX, vertex[0]);
    maxX = Math.max(maxX, vertex[0]);
    minZ = Math.min(minZ, vertex[2]);
    maxZ = Math.max(maxZ, vertex[2]);
  }
  return { minX, maxX, minZ, maxZ };
}

describe('geometria IFC', () => {
  it('estrae un profilo rettangolare estruso', () => {
    const geometry = parseIfcGeometry(HEADER + RECTANGLE);
    expect(geometry.solids).toBe(1);
    expect(geometry.mesh.triangles).toHaveLength(12);
    const box = bounds(geometry.mesh);
    expect(box.minX).toBeCloseTo(-1, 6);
    expect(box.maxX).toBeCloseTo(1, 6);
    expect(box.minZ).toBeCloseTo(0, 6);
    expect(box.maxZ).toBeCloseTo(3, 6);
  });

  it('approssima un profilo circolare con un poligono', () => {
    const circle = `
#7=IFCCIRCLEPROFILEDEF(.AREA.,$,#6,1.);
#8=IFCEXTRUDEDAREASOLID(#7,#4,#2,1.);
`;
    const geometry = parseIfcGeometry(HEADER + circle);
    expect(geometry.mesh.triangles).toHaveLength(124);
  });

  it('legge un profilo arbitrario da IFCINDEXEDPOLYCURVE', () => {
    const arbitrary = `
#60=IFCCARTESIANPOINTLIST2D(((0.,0.),(1.,0.),(1.,1.),(0.,1.)));
#61=IFCINDEXEDPOLYCURVE(#60,$,$);
#62=IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,#61);
#63=IFCEXTRUDEDAREASOLID(#62,#4,#2,1.);
`;
    const geometry = parseIfcGeometry(HEADER + arbitrary);
    expect(geometry.mesh.triangles).toHaveLength(12);
  });

  it('legge una B-rep sfaccettata', () => {
    const brep = `
#10=IFCCARTESIANPOINT((0.,0.,0.));
#11=IFCCARTESIANPOINT((1.,0.,0.));
#12=IFCCARTESIANPOINT((0.,1.,0.));
#13=IFCPOLYLOOP((#10,#11,#12));
#14=IFCFACEOUTERBOUND(#13,.T.);
#15=IFCFACE((#14));
#16=IFCCLOSEDSHELL((#15));
#17=IFCFACETEDBREP(#16);
`;
    const geometry = parseIfcGeometry(brep);
    expect(geometry.faces).toBe(1);
    expect(geometry.mesh.triangles).toHaveLength(1);
  });

  it('applica il mapped item e il placement del prodotto', () => {
    const mapped = `
#20=IFCGEOMETRICREPRESENTATIONCONTEXT($,$,3,$,$);
#21=IFCSHAPEREPRESENTATION(#20,'Body','SweptSolid',(#8));
#22=IFCREPRESENTATIONMAP(#4,#21);
#23=IFCCARTESIANPOINT((5.,0.,0.));
#24=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,$,#23,$);
#25=IFCMAPPEDITEM(#22,#24);
#26=IFCSHAPEREPRESENTATION(#20,'Body','MappedRepresentation',(#25));
#27=IFCPRODUCTDEFINITIONSHAPE($,$,(#26));
#28=IFCLOCALPLACEMENT($,#4);
#29=IFCBUILDINGELEMENTPROXY('a',$,$,$,$,#28,#27,$,$);
`;
    const geometry = parseIfcGeometry(HEADER + RECTANGLE + mapped);
    const box = bounds(geometry.mesh);
    expect(box.minX).toBeCloseTo(4, 6);
    expect(box.maxX).toBeCloseTo(6, 6);
  });

  it('somma il placement gerarchico del prodotto', () => {
    const placed = `
#30=IFCCARTESIANPOINT((10.,0.,0.));
#31=IFCAXIS2PLACEMENT3D(#30,#2,#3);
#32=IFCLOCALPLACEMENT($,#31);
#33=IFCSHAPEREPRESENTATION($,$,3,(#8));
#34=IFCPRODUCTDEFINITIONSHAPE($,$,(#33));
#35=IFCWALL('b',$,$,$,$,#32,#34,$,$);
`;
    const geometry = parseIfcGeometry(HEADER + RECTANGLE + placed);
    const box = bounds(geometry.mesh);
    expect(box.minX).toBeCloseTo(9, 6);
    expect(box.maxX).toBeCloseTo(11, 6);
  });

  it('usa il primo operando di un risultato booleano', () => {
    const boolean = `
#40=IFCEXTRUDEDAREASOLID(#7,#4,#2,10.);
#41=IFCBOOLEANCLIPPINGRESULT(#8,#40);
`;
    const geometry = parseIfcGeometry(HEADER + RECTANGLE + boolean);
    expect(geometry.mesh.triangles).toHaveLength(12);
  });

  it('restituisce una mesh vuota se il file non contiene geometria', () => {
    const geometry = parseIfcGeometry(`#1=IFCPROJECT('x',$,$,$,$,$,$,$,$);`);
    expect(geometry.mesh.triangles).toHaveLength(0);
    expect(geometry.solids).toBe(0);
  });

  it('produce voxel da una estrusione IFC', () => {
    const geometry = parseIfcGeometry(HEADER + RECTANGLE);
    const data = voxeliseMesh(geometry.mesh, GRID, MAT.CONCRETE);
    const filled = data.reduce((total, value) => total + (value === MAT.CONCRETE ? 1 : 0), 0);
    expect(filled).toBeGreaterThan(0);
  });
});
