using System;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using NetTopologySuite.IO;

namespace WebApplication3.Common
{
    public static partial class Geo
    {
        /// <summary>
        /// Accepts POINT, LINESTRING, or POLYGON WKT. Normalizes SRID and returns the Geometry.
        /// Throws ArgumentException for anything else.
        /// </summary>
        public static Geometry ParseAllowedWkt(string wkt, GeometryFactory gf)
        {
            if (string.IsNullOrWhiteSpace(wkt))
                throw new ArgumentException("WKT boş olamaz.", nameof(wkt));

            try
            {
                var reader = new WKTReader(gf);
                var g = reader.Read(wkt.Trim());

                if (g is Point or LineString or Polygon)
                {
                    if (g.SRID == 0) g.SRID = gf.SRID;
                    return g;
                }

                throw new ArgumentException("Sadece POINT, LINESTRING veya POLYGON kabul edilir.");
            }
            catch (ParseException ex)
            {
                throw new ArgumentException("Geçersiz WKT formatı. Örnekler: POINT(29 41), LINESTRING(29 41, 30 42), POLYGON((...))", ex);
            }
        }

        /// <summary>
        /// Returns (Type, NormalizedWkt) for allowed geometry types.
        /// Type is one of: Point, LineString, Polygon.
        /// </summary>
        public static (string Type, string NormalizedWkt) GetTypeAndNormalizedWkt(string wkt, GeometryFactory gf)
        {
            var g = ParseAllowedWkt(wkt, gf);
            var writer = new WKTWriter();
            var normalized = writer.Write(g);
            return (g.GeometryType, normalized);
        }
    }
}
