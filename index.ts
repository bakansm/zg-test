import { ethers } from 'ethers';
import {
  createZGComputeNetworkBroker,
  ZGComputeNetworkBroker,
} from '@0glabs/0g-serving-broker';
import * as readline from 'readline';
import { config } from 'dotenv';

config({ path: '.env.local' });

type ServiceStructOutput = {
  provider: string; // Provider's wallet address (unique identifier)
  serviceType: string; // Type of service
  url: string; // Service URL
  inputPrice: bigint; // Price for input processing
  outputPrice: bigint; // Price for output generation
  updatedAt: bigint; // Last update timestamp
  model: string; // Model identifier
  verifiability: string; // Indicates how the service's outputs can be verified. 'TeeML' means it runs with verification in a Trusted Execution Environment. An empty value means no verification.
};

type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

// Initialize readline interface
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

// Function to ask for user input
function askQuestion(question: string): Promise<string> {
  return new Promise(resolve => {
    rl.question(question, answer => {
      resolve(answer);
    });
  });
}

// Function to send message to AI service
async function sendMessage(
  broker: ZGComputeNetworkBroker,
  providerAddress: string,
  endpoint: string,
  model: string,
  conversationHistory: ChatMessage[]
): Promise<string | null> {
  try {
    // Generate auth headers (single use)
    console.log('🔐 Generating auth headers... ');
    const lastUserMessage =
      conversationHistory[conversationHistory.length - 1].content;
    const headers = await broker.inference.getRequestHeaders(
      providerAddress,
      lastUserMessage
    );

    console.log('📤 Sending request...');
    const response = await fetch(`${endpoint}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        messages: conversationHistory,
        model: model,
      }),
    });

    console.log('📥 Getting response...');
    const data = await response.json();

    const answer = data.choices[0].message.content;
    console.log('\n🤖 AI Response:');
    console.log('─'.repeat(50));
    console.log(answer);
    console.log('─'.repeat(50));

    console.log('✅ Processing response...');
    const valid = await broker.inference.processResponse(
      providerAddress,
      answer,
      data.id
    );

    console.log(`Response validation: ${valid ? '✅ Valid' : '❌ Invalid'}\n`);

    return valid ? answer : null;
  } catch (error) {
    console.error('❌ Error sending message:', error);
    return null;
  }
}

async function main() {
  const provider = new ethers.JsonRpcProvider('https://evmrpc-testnet.0g.ai');
  const providerWallet = new ethers.Wallet(
    process.env.PRIVATE_KEY_PROVIDER!,
    provider
  );
  const consumerWallet = new ethers.Wallet(
    process.env.PRIVATE_KEY_CONSUMER!,
    provider
  );
  const providerBroker = await createZGComputeNetworkBroker(providerWallet);
  const consumerBroker = await createZGComputeNetworkBroker(consumerWallet);
  // await consumerBroker.ledger.addLedger(0.1);
  // console.log('Added 0.1 OG tokens (~10,000 requests)');

  // Discover Available Services
  console.log('🔍 List services...');
  const services: ServiceStructOutput[] = (
    await providerBroker.inference.listService()
  ).map(service => ({
    provider: service.provider,
    serviceType: service.serviceType,
    url: service.url, // Service URL
    inputPrice: service.inputPrice, // Price for input processing
    outputPrice: service.outputPrice, // Price for output generation
    updatedAt: service.updatedAt, // Last update timestamp
    model: service.model, // Model identifier
    verifiability: service.verifiability, // Indicates how the service's outputs can be verified. 'TeeML' means it runs with verification in a Trusted Execution Environment. An empty value means no verification.
  }));
  console.log('services: ', services);

  // Get Provider Addresses
  console.log('📋 Get provider addresses...');
  const providers = services.map(service => service.provider);
  console.log('providers: ', providers);

  // Acknowledge Provider Signer
  console.log('🤝 Acknowledge provider signer...');
  await providerBroker.inference.acknowledgeProviderSigner(providers[0]);
  await consumerBroker.inference.acknowledgeProviderSigner(providers[0]);

  // Get Service Metadata
  console.log('📊 Get service metadata...');
  const metadata = await providerBroker.inference.getServiceMetadata(
    providers[0]
  );
  const endpoint = metadata.endpoint;
  const model = metadata.model;
  console.log('endpoint: ', endpoint);
  console.log('model: ', model);

  console.log('\n' + '═'.repeat(60));
  console.log('🎯 Chat Interface Ready!');
  console.log('💡 Type your message and press Enter');
  console.log('💡 Type "quit" or "exit" to stop');
  console.log('💡 Type "clear" to clear conversation history');
  console.log('═'.repeat(60) + '\n');

  // Initialize conversation history with system prompt
  const conversationHistory: ChatMessage[] = [
    {
      role: 'system',
      content: 'Your name is Cognito Protocol AI. You are a helpful assistant.',
    },
  ];

  // Interactive chat loop
  while (true) {
    try {
      const userInput = await askQuestion('👤 You: ');

      // Check for exit commands
      if (
        userInput.toLowerCase() === 'quit' ||
        userInput.toLowerCase() === 'exit'
      ) {
        console.log('👋 Goodbye!');
        break;
      }

      // Check for clear command
      if (userInput.toLowerCase() === 'clear') {
        conversationHistory.length = 1; // Keep only the system message
        console.log('🧹 Conversation history cleared!\n');
        continue;
      }

      // Skip empty messages
      if (!userInput.trim()) {
        console.log('⚠️  Please enter a message.\n');
        continue;
      }

      // Add user message to conversation history
      conversationHistory.push({
        role: 'user',
        content: userInput,
      });

      // Send message with conversation history
      const aiResponse = await sendMessage(
        consumerBroker,
        providers[0],
        endpoint,
        model,
        conversationHistory
      );

      // Add AI response to conversation history if valid
      if (aiResponse) {
        conversationHistory.push({
          role: 'assistant',
          content: aiResponse,
        });
      }
    } catch (error) {
      console.error('❌ Error in chat loop:', error);
    }
  }

  rl.close();
}

main().catch(console.error);
