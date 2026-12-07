/*
  Warnings:

  - You are about to drop the column `cidade` on the `Evento` table. All the data in the column will be lost.
  - You are about to drop the column `nomeLocal` on the `Evento` table. All the data in the column will be lost.
  - Added the required column `enderecoId` to the `Evento` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "Evento_cidade_idx";

-- AlterTable
ALTER TABLE "Evento" DROP COLUMN "cidade",
DROP COLUMN "nomeLocal",
ADD COLUMN     "enderecoId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "Endereco" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "logradouro" TEXT,
    "numero" TEXT,
    "complemento" TEXT,
    "bairro" TEXT,
    "cidade" TEXT NOT NULL,
    "estado" TEXT,
    "cep" TEXT,
    "pais" TEXT NOT NULL DEFAULT 'BR',
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Endereco_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Endereco_cidade_idx" ON "Endereco"("cidade");

-- CreateIndex
CREATE INDEX "Endereco_latitude_longitude_idx" ON "Endereco"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "Evento_enderecoId_idx" ON "Evento"("enderecoId");

-- AddForeignKey
ALTER TABLE "Evento" ADD CONSTRAINT "Evento_enderecoId_fkey" FOREIGN KEY ("enderecoId") REFERENCES "Endereco"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
