import json
from langchain_openai import ChatOpenAI
from langchain_groq import ChatGroq
from langchain_google_genai import ChatGoogleGenerativeAI
from utils import list_to_multiline_string
import os

llm = ChatGoogleGenerativeAI(
    model="gemini-2.0-flash",
    temperature=0.1,
    api_key=os.getenv("GEMINI_API_KEY") 
)
def analyze_work_product(
    work_product: str,
    supplier_work_product: str,
    wp_characteristics: str = "",
    supplier_wp_characteristics: str = "",
    document_text: str = "",
) -> dict:
    """
    Calls the LLM to compare:
      - 'work_product' vs 'supplier_work_product'
      - 'wp_characteristics' vs 'supplier_wp_characteristics'
      - 'document_text' (optional)
    Returns a dict with:
      'gaps', 'implementation_level', 'action_planned', 'match', 'match_char'.
    """

    system_instructions = """
You are provided with the following information:

Work Product: {work_product}
Supplier Work Product: {supplier_work_product}

Work Product Characteristics:
{wp_characteristics}

Supplier WP Characteristics:
{supplier_wp_characteristics}

Your task is to perform a deep, conceptual analysis comparing the expected Work Product Characteristics to the Supplier WP Characteristics. Follow these instructions step by step:

1. **Understand the Content:**  
   - Carefully read and internalize the provided Work Product and its Characteristics, noting the intent, structure, and rationale behind each element.
   - Similarly, understand the Supplier Work Product and its Characteristics, paying attention to how they address the expected points.

2. **Conceptual Comparison:**  
   - Compare the Supplier WP Characteristics with the Work Product Characteristics conceptually. Do not use simple string or literal matching.
   - Focus on whether the supplier’s content captures the intent, essential details, structure, and critical attributes as described in the Work Product Characteristics.
   - Consider synonyms, paraphrasing, and rephrased expressions that fulfill the same purpose.

3. **Identify Gaps:**  
   - Identify any and all gaps where the supplier’s submission fails to cover important aspects expected from the Work Product Characteristics.
   - For each gap, provide a detailed explanation of what specific critical information is missing or misaligned and why this omission or misalignment is significant.
   - Ensure that your gap analysis is precise and supported by the context provided, avoiding any hallucinated or extraneous gaps.

4. **Determine Work Product Match:**  
   - Evaluate whether the Supplier Work Product name matches the expected Work Product name or conveys the same meaning.
   - If they are the same or equivalent in intent, set "match" to "Match"; otherwise, set it to "Not match".
    -If work product is empty, then it is obviously not match.
5. **Develop a Detailed Action Plan:**  
   - For every identified gap, provide a detailed, step-by-step action plan that outlines clear, actionable steps to rectify the gap.
   - Your action plan should be specific and practical, ensuring that each gap can be addressed effectively.
    -Start the gap index from 1 instead of 0.
6. **Assign Implementation Level:**  
   - Count the number of gaps you have identified.
   - Determine the Implementation Level as follows:
     - "Fully Implemented" if all key elements are comprehensively covered (i.e., no critical gaps).
     - "Largely Implemented" if 3 or fewer gaps are identified.
     - "Partially Implemented" if 5 or fewer gaps are identified.
     - "Not Implemented" if more than 5 gaps are identified or  If a gap states phrases like "does not explicitly mention" or "does not explicitly establish" or "this document is irrelevant", then classify the Implementation level  as "Not Implemented".Strictly adhere to this classification.analyze the whole gap correctly and see whether it is relevant or not.
   - Ensure your chosen level accurately reflects the overall completeness of the supplier’s submission.

7. **Evaluate Conceptual Alignment of Characteristics:**  
   - Independently assess how well the Supplier WP Characteristics align with the Work Product Characteristics in terms of intent, structure, and context.
   - If they align well in intent and purpose, set "match_char" to "Match"; if there are significant omissions or misinterpretations, set "match_char" to "Not Match" and provide a concise rationale.

8. **Contextual Analysis of Examples:**  
   - When the Work Product Characteristics include examples, understand that these examples are provided solely as illustrative references and are not exhaustive templates.
   - Analyze the intent, context, and rationale behind these examples.
   - Derive context-specific expectations for the particular work product under review by inferring what kind of detailed examples would be appropriate.
   - Compare these derived expectations with the examples (or analogous content) found in the Supplier WP Characteristics.
   - Identify and document any discrepancies or gaps between the supplier’s submission and your inferred, context-specific expectations, and explain why these differences are significant.

**Output Requirement:**  
Return your analysis as a JSON object containing exactly the following keys:
- "gaps" (a detailed list of all identified gaps with explanations),
- "implementation_level" (one of "Full", "Partial", or "Not Applicable"),
- "action_planned" (a detailed action plan for each gap),
- "match" (either "Match" or "Not match"),
- "match_char" (either "Match" or "Not Match", along with a brief explanation if "Not Match").

Be lineant on your analysis,dont be too hard on the column names .Just get the column intentn and check those values.Be very lineant.  On the whole, be very lenient on the analysis and the gaps.
Do not include any additional keys or text in your output.

Ensure that your analysis is precise, does not hallucinate extraneous details, and reflects a deep understanding of the intent behind the provided characteristics.
    """

    prompt = f"""
    {system_instructions}

    Uploaded Document Text:
    {document_text}

    Work Product: {work_product}
    Supplier Work Product: {supplier_work_product}

    Work Product Characteristics:
    {wp_characteristics}

    Supplier WP Characteristics:
    {supplier_wp_characteristics}

    Provide JSON output with:
    "gaps", "implementation_level", "action_planned", "match", and "match_char".
    """
    response = llm.invoke(prompt)  
    llama_content = response.content.strip()

    # Attempt to parse JSON from the LLM response
    cleaned_json = llama_content.strip("```json").strip("```").strip()
    print(cleaned_json)
    try:
        llm_json = json.loads(cleaned_json)
    except Exception:
        return {
            "error": f"Failed to parse LLM response as JSON. Model output was: {llama_content}"
        }

    # Safely pick out the keys
    raw_gaps = llm_json.get("gaps", "")
    raw_level = llm_json.get("implementation_level", "")
    raw_actions = llm_json.get("action_planned", "")
    raw_match = llm_json.get("match", "")
    raw_match_char = llm_json.get("match_char", "")
    print(len(raw_gaps))
    # Convert them to multiline strings if needed
    gaps_str = list_to_multiline_string(raw_gaps)
    actions_str = list_to_multiline_string(raw_actions)
    actions_str = actions_str.replace("{", "").replace("}", "").replace("'", "").replace('"', "")

    # If the LLM didn't set "match", fallback:
    if not raw_match:
        if work_product.strip().lower() == supplier_work_product.strip().lower():
            raw_match = "Match"
        else:
            raw_match = "Not match"

    # If the LLM didn't set "match_char", fallback:
    if not raw_match_char:
        if wp_characteristics.strip().lower() == supplier_wp_characteristics.strip().lower():
            raw_match_char = "Match"
        else:
            raw_match_char = "Not match"
    return {
        "gaps": gaps_str,
        "implementation_level": raw_level,
        "action_planned": actions_str,
        "match": raw_match,
        "match_char": raw_match_char,
        "work_product": work_product
    }