import Image from "next/image";

export const swaggerImage = "/images/election-swagger.jpg";
export const swaggerAlt = "Original Swagger interface with candidate and result endpoints";

export function SwaggerImage({ sizes, eager }: { sizes: string; eager?: boolean }) {
  return <Image src={swaggerImage} alt={swaggerAlt} width={1720} height={730} sizes={sizes} loading={eager ? "eager" : undefined} />;
}
