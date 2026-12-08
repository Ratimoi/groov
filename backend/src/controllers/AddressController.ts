import { NextFunction, Request, Response } from "express";
import type { AddressModel } from "../models/AddressModel";
import { parseAddressCreate } from "../utils/addressInput";

export class AddressController {
  private addressModel: AddressModel;

  constructor(addressModel: AddressModel) {
    this.addressModel = addressModel;
  }

  // Público: o app lista os locais ao criar ou editar um evento. `?q=` filtra por nome, cidade ou bairro.
  findAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const busca = typeof req.query.q === "string" ? req.query.q : undefined;
      res.status(200).json(await this.addressModel.findAll(busca));
    } catch (error) {
      next(error);
    }
  };

  // Qualquer pessoa logada cadastra um local novo (como qualquer uma cria evento).
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = parseAddressCreate(req.body);
      res.status(201).json(await this.addressModel.create(data));
    } catch (error) {
      next(error);
    }
  };
}
