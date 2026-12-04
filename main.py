

from pwdlib import PasswordHash
import jwt
import os
from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv
from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ConfigDict
import pandas as pd
import numpy as np
import joblib
import io
import uuid
from pathlib import Path

from database import get_connection

# Load environment variables from .env
load_dotenv(override=True)

# Secret key for JWT authentication
SECRET_KEY = os.getenv("SECRET_KEY")

if not SECRET_KEY:
    raise ValueError("SECRET_KEY is missing from .env file")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

# Password hashing
password_hash = PasswordHash.recommended()

# Token authentication
security = HTTPBearer()

# --------------------------------
# 1. CREATE FASTAPI APPLICATION
# --------------------------------

app = FastAPI(
    title="Bank Marketing Prediction API",
    description="Predict whether a customer will subscribe to a term deposit.",
    version="1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://bankplus-ai-1.onrender.com"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)



# --------------------------------
# 2. LOAD SAVED MODEL
# --------------------------------

BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "bank_marketing_model_final_0.59.pkl"

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Model file not found: {MODEL_PATH}"
    )

saved_data = joblib.load(MODEL_PATH)

model = saved_data["model"]
threshold = float(saved_data["threshold"])

if threshold != 0.59:
    raise ValueError(
        f"Expected threshold 0.59, but loaded {threshold}"
    )

print("Random Forest model loaded successfully!")
print("Decision threshold:", threshold)
print("Model classes:", model.classes_)


# Manager login input
class LoginRequest(BaseModel):
    email: str
    password: str
# --------------------------------
# 3. CUSTOMER INPUT FIELDS
# --------------------------------

class CustomerData(BaseModel):

    model_config = ConfigDict(extra="forbid")

    age: int = Field(ge=18, le=120)

    job: str
    marital: str
    education: str
    default: str
    housing: str
    loan: str
    contact: str
    month: str
    day_of_week: str

    campaign: int = Field(ge=1)
    pdays: float = Field(ge=0)
    previous: int = Field(ge=0)
    poutcome: str

    emp_var_rate: float = Field(alias="emp.var.rate")
    cons_price_idx: float = Field(alias="cons.price.idx")
    cons_conf_idx: float = Field(alias="cons.conf.idx")
    euribor3m: float
    nr_employed: float = Field(alias="nr.employed")


# --------------------------------
# 4. COMMON PREDICTION FUNCTION
# --------------------------------

def prepare_prediction_data(dataframe):

    dataframe = dataframe.copy()

    # Feature engineering
    dataframe["previously_contacted"] = np.where(
        dataframe["pdays"] == 999, 0, 1
    )

    dataframe.loc[
        dataframe["pdays"] == 999, "pdays"
    ] = np.nan

    # Arrange columns in training order
    dataframe = dataframe[
        [
            "age",
            "campaign",
            "pdays",
            "previous",
            "emp.var.rate",
            "cons.price.idx",
            "cons.conf.idx",
            "euribor3m",
            "nr.employed",
            "previously_contacted",
            "job",
            "marital",
            "education",
            "default",
            "housing",
            "loan",
            "contact",
            "month",
            "day_of_week",
            "poutcome"
        ]
    ]

    return dataframe


# --------------------------------
# 5. HOME ROUTE
# --------------------------------

@app.get("/")
def home():

    return {
        "message": "Bank Marketing Prediction API is running!",
        "model": "Random Forest",
        "threshold": threshold
    }


# --------------------------------
# MANAGER LOGIN AND AUTHENTICATION
# --------------------------------

def create_access_token(manager_id, email):

    expire_time = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    token_data = {
        "sub": str(manager_id),
        "email": email,
        "exp": expire_time
    }

    token = jwt.encode(
        token_data,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return token


@app.post("/login")
def manager_login(data: LoginRequest):

    connection = None
    cursor = None

    try:

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT manager_id, manager_name, email, password_hash
            FROM bank_managers
            WHERE email = %s
            """,
            (data.email,)
        )

        manager = cursor.fetchone()

        # Check whether manager exists
        if not manager:
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password"
            )

        # Verify manager password
        if not password_hash.verify(
            data.password,
            manager["password_hash"]
        ):
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password"
            )

        # Generate login token
        access_token = create_access_token(
            manager["manager_id"],
            manager["email"]
        )

        return {
            "message": "Login successful",
            "access_token": access_token,
            "token_type": "bearer",
            "manager_id": manager["manager_id"],
            "manager_name": manager["manager_name"],
            "email": manager["email"]
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Login failed: {str(e)}"
        )

    finally:

        if cursor:
            cursor.close()

        if connection:
            connection.close()


# Verify the login token
def get_current_manager(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):

    token = credentials.credentials

    try:

        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        manager_id = int(payload["sub"])

        return {
            "manager_id": manager_id,
            "email": payload["email"]
        }

    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):

        raise HTTPException(
            status_code=401,
            detail="Invalid or expired login token. Please log in again."
        )

# --------------------------------
# 6. INDIVIDUAL CUSTOMER PREDICTION
# --------------------------------


# --------------------------------
# 6. INDIVIDUAL CUSTOMER PREDICTION
# --------------------------------

@app.post("/predict")
def predict_customer(
    data: CustomerData,
    current_manager: dict = Depends(get_current_manager)):

    connection = None
    cursor = None

    try:

        # Generate unique customer ID
        customer_id = "IND-" + uuid.uuid4().hex[:12].upper()

        # Get ID of logged-in manager
        manager_id = current_manager["manager_id"]

        # Get customer input
        customer = data.model_dump(by_alias=True)

        input_data = pd.DataFrame([customer])

        # Prepare model input
        input_data = prepare_prediction_data(input_data)

        # Predict probability
        probabilities = model.predict_proba(input_data)[0]

        classes = list(model.classes_)

        if 1 not in classes:
            raise ValueError("The saved model does not contain class 1.")

        positive_index = classes.index(1)

        probability = float(probabilities[positive_index])

        prediction = int(probability >= threshold)

        result = "Yes" if prediction == 1 else "No"

        # Connect to MySQL
        connection = get_connection()
        connection.start_transaction()

        cursor = connection.cursor()

        # Save customer details
        insert_customer_sql = """
            INSERT INTO customers
            (
                customer_id, age, job, marital, education,
                default_status, housing, loan, contact,
                month, day_of_week, campaign, pdays,
                previous, poutcome, emp_var_rate,
                cons_price_idx, cons_conf_idx, euribor3m,
                nr_employed
            )
            VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
            )
        """

        customer_values = [
            customer_id,
            customer["age"],
            customer["job"],
            customer["marital"],
            customer["education"],
            customer["default"],
            customer["housing"],
            customer["loan"],
            customer["contact"],
            customer["month"],
            customer["day_of_week"],
            customer["campaign"],
            customer["pdays"],
            customer["previous"],
            customer["poutcome"],
            customer["emp.var.rate"],
            customer["cons.price.idx"],
            customer["cons.conf.idx"],
            customer["euribor3m"],
            customer["nr.employed"]
        ]

        cursor.execute(
            insert_customer_sql,
            customer_values
        )

        # Save individual prediction
        insert_prediction_sql = """
            INSERT INTO predictions
            (
                customer_id,
                manager_id,
                batch_id,
                prediction,
                probability,
                threshold
            )
            VALUES (%s, %s, NULL, %s, %s, %s)
        """

        cursor.execute(
            insert_prediction_sql,
            (
                customer_id,
                manager_id,
                result,
                round(probability, 6),
                threshold
            )
        )

        # Save changes
        connection.commit()

        return {
            "message": "Individual prediction completed successfully!",
            "customer_id": customer_id,
            "prediction": prediction,
            "subscription": result,
            "probability": round(probability, 4),
            "probability_percentage": round(probability * 100, 2),
            "threshold": threshold,
            "saved_to_database": True,
            "message_detail": (
                "Customer is predicted to subscribe."
                if prediction == 1
                else "Customer is predicted not to subscribe."
            )
        }

    except Exception as e:

        if connection:
            connection.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {str(e)}"
        )

    finally:

        if cursor:
            cursor.close()

        if connection:
            connection.close()


# --------------------------------
# 7. BULK CSV CUSTOMER PREDICTION
# --------------------------------

@app.post("/predict-csv")
async def predict_csv(
    file: UploadFile = File(...),
    current_manager: dict = Depends(get_current_manager)
):

    manager_id = current_manager["manager_id"]

    connection = None
    cursor = None

    try:

        # Check file extension
        if not file.filename.lower().endswith(".csv"):
            raise HTTPException(
                status_code=400,
                detail="Please upload a CSV file."
            )

        # Read uploaded file
        contents = await file.read()

        if len(contents) == 0:
            raise HTTPException(
                status_code=400,
                detail="The uploaded CSV file is empty."
            )

        if len(contents) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=400,
                detail="CSV file must be smaller than 10 MB."
            )

        dataframe = pd.read_csv(
            io.BytesIO(contents),
            dtype={"customer_id": str}
        )

        # Required CSV columns
        required_columns = [
            "customer_id",
            "age",
            "job",
            "marital",
            "education",
            "default",
            "housing",
            "loan",
            "contact",
            "month",
            "day_of_week",
            "campaign",
            "pdays",
            "previous",
            "poutcome",
            "emp.var.rate",
            "cons.price.idx",
            "cons.conf.idx",
            "euribor3m",
            "nr.employed"
        ]

        # Check missing columns
        missing_columns = [
            column for column in required_columns
            if column not in dataframe.columns
        ]

        if missing_columns:
            raise HTTPException(
                status_code=400,
                detail=f"Missing CSV columns: {missing_columns}"
            )

        dataframe = dataframe[required_columns].copy()

        # Check customer IDs
        dataframe["customer_id"] = (
            dataframe["customer_id"].str.strip()
        )

        if dataframe.empty:
            raise HTTPException(
                status_code=400,
                detail="CSV contains no customer records."
            )

        if dataframe["customer_id"].isna().any():
            raise HTTPException(
                status_code=400,
                detail="Every customer must have a customer_id."
            )

        if (dataframe["customer_id"] == "").any():
            raise HTTPException(
                status_code=400,
                detail="Customer IDs cannot be empty."
            )

        if dataframe["customer_id"].duplicated().any():
            raise HTTPException(
                status_code=400,
                detail="Duplicate customer IDs found in the CSV."
            )

        # Convert numerical columns
        numeric_columns = [
            "age",
            "campaign",
            "pdays",
            "previous",
            "emp.var.rate",
            "cons.price.idx",
            "cons.conf.idx",
            "euribor3m",
            "nr.employed"
        ]

        for column in numeric_columns:

            original = dataframe[column]

            converted = pd.to_numeric(
                original,
                errors="coerce"
            )

            invalid = original.notna() & converted.isna()

            if invalid.any():
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid numerical values in column: {column}"
                )

            dataframe[column] = converted

        # Check important customer values
        if (
            dataframe["age"].notna()
            & ~dataframe["age"].between(18, 120)
        ).any():
            raise HTTPException(
                status_code=400,
                detail="Customer age must be between 18 and 120."
            )

        if (
            dataframe["campaign"].notna()
            & (dataframe["campaign"] < 1)
        ).any():
            raise HTTPException(
                status_code=400,
                detail="Campaign must be at least 1."
            )

        if (
            dataframe["pdays"].notna()
            & (dataframe["pdays"] < 0)
        ).any():
            raise HTTPException(
                status_code=400,
                detail="pdays cannot be negative."
            )

        if (
            dataframe["previous"].notna()
            & (dataframe["previous"] < 0)
        ).any():
            raise HTTPException(
                status_code=400,
                detail="previous cannot be negative."
            )

        # Prepare data for model
        customer_ids = dataframe["customer_id"].tolist()

        model_data = dataframe.drop(
            columns=["customer_id"]
        )

        model_data = prepare_prediction_data(model_data)

        # Generate probabilities
        probabilities = model.predict_proba(model_data)

        classes = list(model.classes_)

        if 1 not in classes:
            raise ValueError("The saved model does not contain class 1.")

        positive_index = classes.index(1)

        yes_probabilities = probabilities[:, positive_index]

        predictions = (
            yes_probabilities >= threshold
        ).astype(int)

        yes_count = int(np.sum(predictions == 1))
        no_count = int(np.sum(predictions == 0))

        # Connect to MySQL
        connection = get_connection()
        connection.start_transaction()

        cursor = connection.cursor()

        # Create upload batch
        cursor.execute(
            """
            INSERT INTO prediction_batches
            (manager_id, file_name, total_records, status)
            VALUES (%s, %s, %s, %s)
            """,
            (
                manager_id,
                file.filename,
                len(dataframe),
                "Completed"
            )
        )

        batch_id = cursor.lastrowid

        # Customer table columns
        customer_columns = [
            "customer_id",
            "age",
            "job",
            "marital",
            "education",
            "default_status",
            "housing",
            "loan",
            "contact",
            "month",
            "day_of_week",
            "campaign",
            "pdays",
            "previous",
            "poutcome",
            "emp_var_rate",
            "cons_price_idx",
            "cons_conf_idx",
            "euribor3m",
            "nr_employed"
        ]

        insert_customer_sql = """
            INSERT INTO customers
            (
                customer_id, age, job, marital, education,
                default_status, housing, loan, contact,
                month, day_of_week, campaign, pdays,
                previous, poutcome, emp_var_rate,
                cons_price_idx, cons_conf_idx, euribor3m,
                nr_employed
            )
            VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
            )
            ON DUPLICATE KEY UPDATE
                age=VALUES(age),
                job=VALUES(job),
                marital=VALUES(marital),
                education=VALUES(education),
                default_status=VALUES(default_status),
                housing=VALUES(housing),
                loan=VALUES(loan),
                contact=VALUES(contact),
                month=VALUES(month),
                day_of_week=VALUES(day_of_week),
                campaign=VALUES(campaign),
                pdays=VALUES(pdays),
                previous=VALUES(previous),
                poutcome=VALUES(poutcome),
                emp_var_rate=VALUES(emp_var_rate),
                cons_price_idx=VALUES(cons_price_idx),
                cons_conf_idx=VALUES(cons_conf_idx),
                euribor3m=VALUES(euribor3m),
                nr_employed=VALUES(nr_employed)
        """

        insert_prediction_sql = """
            INSERT INTO predictions
            (
                customer_id,
                manager_id,
                batch_id,
                prediction,
                probability,
                threshold
            )
            VALUES (%s, %s, %s, %s, %s, %s)
        """

        results = []

        # Save each customer and prediction
        for index, row in dataframe.iterrows():

            customer_values = [
                row["customer_id"],
                row["age"],
                row["job"],
                row["marital"],
                row["education"],
                row["default"],
                row["housing"],
                row["loan"],
                row["contact"],
                row["month"],
                row["day_of_week"],
                row["campaign"],
                row["pdays"],
                row["previous"],
                row["poutcome"],
                row["emp.var.rate"],
                row["cons.price.idx"],
                row["cons.conf.idx"],
                row["euribor3m"],
                row["nr.employed"]
            ]

            # Convert missing values to SQL NULL
            customer_values = [
                None if pd.isna(value) else (
                    value.item() if isinstance(value, np.generic)
                    else value
                )
                for value in customer_values
            ]

            cursor.execute(
                insert_customer_sql,
                customer_values
            )

            probability = float(yes_probabilities[index])
            prediction = int(predictions[index])

            subscription = "Yes" if prediction == 1 else "No"

            cursor.execute(
                insert_prediction_sql,
                (
                    customer_ids[index],
                    manager_id,
                    batch_id,
                    subscription,
                    round(probability, 6),
                    threshold
                )
            )

            results.append({
                "customer_id": customer_ids[index],
                "prediction": subscription,
                "probability": round(probability, 6),
                "threshold": threshold
            })

        # Save all changes
        connection.commit()

        return {
            "message": "CSV predictions completed successfully!",
            "batch_id": batch_id,
            "total_records": len(dataframe),
            "yes_count": yes_count,
            "no_count": no_count,
            "threshold": threshold,
            "results": results
        }

    except HTTPException:
        if connection:
            connection.rollback()
        raise

    except Exception as e:

        if connection:
            connection.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"CSV prediction failed: {str(e)}"
        )

    finally:

        if cursor:
            cursor.close()

        if connection:
            connection.close()
# --------------------------------
# 8. CUSTOMER HISTORY
# --------------------------------

@app.get("/history")
def get_customer_history(
    search: str = "",
    prediction: str = "",
    current_manager: dict = Depends(get_current_manager)
):
    connection = None
    cursor = None

    try:
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        sql = """
            SELECT
                p.prediction_id,
                p.customer_id,
                c.age,
                c.job,
                c.education,
                p.prediction,
                p.probability,
                p.threshold,
                p.batch_id,
                b.file_name,
                p.predicted_at
            FROM predictions p
            INNER JOIN customers c
                ON p.customer_id = c.customer_id
            LEFT JOIN prediction_batches b
                ON p.batch_id = b.batch_id
            WHERE 1=1
        """

        values = []

        if search.strip():
            sql += " AND p.customer_id LIKE %s"
            values.append("%" + search.strip() + "%")

        if prediction.strip().lower() in ["yes", "no"]:
            sql += " AND LOWER(p.prediction) = %s"
            values.append(prediction.strip().lower())

        sql += " ORDER BY p.predicted_at DESC"

        cursor.execute(sql, tuple(values))
        records = cursor.fetchall()

        return {
            "total_records": len(records),
            "results": records
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load customer history: {str(e)}"
        )

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# --------------------------------
# 9. REPORTS AND ANALYTICS
# --------------------------------

@app.get("/reports")
def get_reports(current_manager: dict = Depends(get_current_manager)):

    connection = None
    cursor = None

    try:
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        # Overall prediction statistics
        cursor.execute("""
            SELECT
                COUNT(*) AS total_predictions,
                SUM(CASE WHEN prediction = 'Yes' THEN 1 ELSE 0 END) AS yes_count,
                SUM(CASE WHEN prediction = 'No' THEN 1 ELSE 0 END) AS no_count,
                AVG(probability) AS average_probability
            FROM predictions
        """)

        summary = cursor.fetchone()

        # Prediction distribution
        cursor.execute("""
            SELECT
                prediction,
                COUNT(*) AS total
            FROM predictions
            GROUP BY prediction
        """)

        distribution = cursor.fetchall()

        # Predictions grouped by CSV batch
        cursor.execute("""
            SELECT
                b.batch_id,
                b.file_name,
                b.total_records,
                b.uploaded_at,
                COUNT(p.prediction_id) AS prediction_count,
                SUM(
                    CASE WHEN p.prediction = 'Yes'
                    THEN 1 ELSE 0 END
                ) AS yes_count,
                SUM(
                    CASE WHEN p.prediction = 'No'
                    THEN 1 ELSE 0 END
                ) AS no_count
            FROM prediction_batches b
            LEFT JOIN predictions p
                ON b.batch_id = p.batch_id
            GROUP BY
                b.batch_id,
                b.file_name,
                b.total_records,
                b.uploaded_at
            ORDER BY b.uploaded_at DESC
        """)

        batches = cursor.fetchall()

        total = int(summary["total_predictions"] or 0)
        yes_count = int(summary["yes_count"] or 0)
        no_count = int(summary["no_count"] or 0)

        average_probability = float(
            summary["average_probability"] or 0
        )

        return {
            "total_predictions": total,
            "yes_count": yes_count,
            "no_count": no_count,
            "yes_percentage": (
                round((yes_count / total) * 100, 2)
                if total > 0 else 0
            ),
            "average_probability": round(
                average_probability * 100, 2
            ),
            "distribution": distribution,
            "batches": batches
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load reports: {str(e)}"
        )

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()