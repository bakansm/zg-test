import { createZGComputeNetworkBroker } from '@0glabs/0g-serving-broker';
import { ethers } from 'ethers';

export const createProviderBroker = async () => {
  const provider = new ethers.JsonRpcProvider('https://evmrpc-testnet.0g.ai');
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY_PROVIDER!, provider);
  const broker = await createZGComputeNetworkBroker(wallet);
  const services = (await broker.inference.listService()).map(
    (service, index) => ({
      id: index,
      ...service,
    })
  );

  return {
    broker,
    provider,
    wallet,
    services,
  };
};
