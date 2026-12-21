import crossShape from "../crossShape.js";

const SIDE = 40;
const WEIGHT = 4;

const reach = ( stroke: number[][] ) => Math.max( ...stroke.map( ( [
  , y
] ) => y ) );

describe(
  "crossShape",
  () => {
    it(
      "draws nothing, then one diagonal, then the other",
      () => {
        expect( crossShape(
          SIDE,
          WEIGHT,
          0
        ) ).toHaveLength( 0 );
        expect( crossShape(
          SIDE,
          WEIGHT,
          0.3
        ) ).toHaveLength( 1 );
        expect( crossShape(
          SIDE,
          WEIGHT,
          0.5
        ) ).toHaveLength( 1 );
        expect( crossShape(
          SIDE,
          WEIGHT,
          0.7
        ) ).toHaveLength( 2 );
      }
    );

    it(
      "has its first diagonal whole at half way, when the sketch switches",
      () => {
        const [
          first
        ] = crossShape(
          SIDE,
          WEIGHT,
          0.5
        );

        expect( first ).toContainEqual( [
          0,
          0
        ] );
        expect( first ).toContainEqual( [
          SIDE,
          SIDE
        ] );
      }
    );

    it(
      "touches the four corners once ticked, the second diagonal mirroring the first",
      () => {
        const [
          first,
          second
        ] = crossShape(
          SIDE,
          WEIGHT,
          1
        );

        expect( second ).toContainEqual( [
          SIDE,
          0
        ] );
        expect( second ).toContainEqual( [
          0,
          SIDE
        ] );
        expect( second ).toEqual( first.map( ( [
          x,
          y
        ] ) => [
          SIDE - x,
          y
        ] ) );
      }
    );

    it(
      "grows steadily and never leaves the box",
      () => {
        let last = 0;

        for ( let progress = 0.02; progress <= 0.5; progress += 0.02 ) {
          const [
            stroke
          ] = crossShape(
            SIDE,
            WEIGHT,
            progress
          );

          expect( reach( stroke ) ).toBeGreaterThan( last );
          last = reach( stroke );

          for ( const [
            x,
            y
          ] of stroke ) {
            expect( Math.min(
              x,
              y
            ) ).toBeGreaterThanOrEqual( 0 );
            expect( Math.max(
              x,
              y
            ) ).toBeLessThanOrEqual( SIDE + 1e-9 );
          }
        }
      }
    );
  }
);
