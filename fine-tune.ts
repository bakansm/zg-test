import { createZGComputeNetworkBroker } from '@0glabs/0g-serving-broker';
import { config } from 'dotenv';
import { ethers } from 'ethers';

config({ path: '.env.local' });

async function main() {
  const provider = new ethers.JsonRpcProvider('https://evmrpc-testnet.0g.ai');
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY!, provider);
  const broker = await createZGComputeNetworkBroker(wallet);

  const services = await broker.fineTuning?.listService();
  console.log('services: ', services);

  const models = await broker.fineTuning?.listModel();
  console.log('models: ', models);
  console.log('model: ', models?.[0]?.[0]);

  const result = await broker.fineTuning?.uploadDataset('./data.zip');
  console.log('result: ', result);
}

main().catch(console.error);
