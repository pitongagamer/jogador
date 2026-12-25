import { z } from "zod";
import { sports, positions, states } from "./core";
export const profile = z.object({
  username: z
    .string()
    .regex(
      /^[a-z0-9_]{3,30}$/,
      "Use de 3 a 30 letras minúsculas, números ou _",
    ),
  name: z
    .string()
    .trim()
    .min(2, "Informe seu nome esportivo.")
    .max(70, "Use até 70 caracteres no nome."),
  city: z
    .string()
    .trim()
    .min(1, "Informe sua cidade.")
    .max(100, "Informe apenas o município."),
  uf: z.string().refine((v) => states.includes(v), "Escolha a UF."),
  height: z.coerce
    .number()
    .int("Informe a altura em centímetros inteiros.")
    .min(80, "Altura mínima: 80 cm.")
    .max(250, "Altura máxima: 250 cm."),
  age: z.coerce
    .number()
    .int("Informe a idade em anos.")
    .min(13, "A idade mínima é 13 anos.")
    .max(100, "Informe uma idade válida."),
  sport: z.string().refine((v) => sports.includes(v), "Escolha a modalidade."),
  pos: z.string().refine((v) => positions.includes(v), "Escolha sua posição."),
  dominant: z.string(),
  availability: z.string(),
});
